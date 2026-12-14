/**
 * PerpetualDusk V3 · Page 17 (`17 永暮残火：篝火首页与先驱选择重构`) Pure Zero-DOM Kernel & Controller
 * (`src/core-sim/v3/campfireAndRoster.ts`)
 *
 * Implements `docs/17_CAMPFIRE_REFACTOR.md` (S5 P0 Data & Scene + S6 P1 Flow & P2 Audio/Visual/Touch)
 * and `docs/v3/UI.md` (`17:F01–F12`):
 *  - Full-screen sanctuary campfire with 3 mutually exclusive ready states (`return | roster | first_sight`)
 *    plus non-empty boot/exception states (`loading | load_error | readonly_recovery`, `F01`).
 *  - 8 Pioneer profiles bound strictly by `MasteryIdV3` to `ROUTES.md` & `PAIRS.md` core data
 *    (never matched by display name; 56 ordered dual-class titles & mechanics `A+B !== B+A`, `F06`).
 *  - Return (`A · 归来`, `F02, F05`): resumes last valid alive pioneer in 1 action; falls back to
 *    Roster (`B · 名册`) without silently substituting another character if last active slot is missing/fallen;
 *    memorial-only state when only fallen hardcore pioneers exist; resumes pending expert danger encounter
 *    in-place without recalculating or skipping (`F05`).
 *  - Roster (`B · 名册`, `F03, F04`): sorts by `level_desc | domain_group | mastery_order` while preserving
 *    selection by stable `{ domain, slotId }` key (never row index); click/touch/arrow only updates preview
 *    (zero mutation to active slot, save, items, clock, or logic RNG); confirm switches active character;
 *    cancel restores original character & focus; domain switch increments `domainRequestEpoch`, purges old
 *    drafts/previews, and drops late async responses (`F04`); fallen expert heroes are gray-shadow read-only.
 *  - First Sight (`C · 初见`, 4-Step Wizard, `F06, F07, F08, F09`):
 *      1. `select_primary`: 8 pioneers in arc, changing primary clears illegal same-mastery secondary with explanation
 *      2. `select_secondary`: remaining 7 masteries, ordered dual-class title & keystone preview, 0 points allocated
 *      3. `inscribe_name`: strict name validation with reason, Normal Q130 shared vs Expert isolated economy notice,
 *         standalone Expert permadeath confirmation (revoked & re-verified on mode toggle), no formal Lv.88 sandbox assets
 *      4. `ignite_campfire`: summary & single commit button `点燃篝火`, single in-flight command lock (`inFlightCommandId`),
 *         revision check (`STALE` re-read & re-confirm), IO failure rollback preserving retryable draft without fake success
 *  - Codex round-trip without active character (`F08`): preserves step, draft & focusKey; static read-only Codex (`0` fake Lv.85).
 *  - Layered Esc unwinding & read-only Archive Management (`F10`, no delete/wipe permission granted; legacy V2 read-only backup/export).
 *  - Co-sourced Canvas & accessible DOM layout (`>= 44×44 CSS px` hitboxes, staggered breathing phases, independent ambient RNG,
 *    reduced-motion & missing-asset static dark-scene degradation, `F11–F12`).
 *
 * Zero-DOM pure TypeScript module.
 */

import { compareCodePointsV3, sha256HexV3 } from './cryptoSha256';
import type { DefinitionRegistryV3 } from './definitions';
import { escapeHtmlPureV3 } from './grailAndCodexProjections';
import { commitIntentV3, type IV3DomainStoragePort } from './intentEngine';
import { buildPage16MasteryCodexReadModelV3, searchPage16MasteryCodexV3 } from './masteryProjections';
import {
  getRouteKitV3,
  MASTERY_IDENTITY_CATALOG_V3,
  MASTERY_ORDER_V3,
} from './masteryRoutes';
import {
  getOrderedPairKeystoneV3,
  type OrderedPairKeyV3,
} from './pairKeystones';
import { SECONDARY_TRANSMUTATION_TABLE_V3 } from './pointsAndPools';
import { MAP_NODE_BY_ID_V3 } from './progressionAndLoot';
import { Xorshift32StreamV3 } from './rng';
import { deepCloneV3 } from './saveProtocol';
import {
  type CharacterSlotV3,
  type DomainIdV3,
  type DomainSnapshotV3,
  type IntentFailureV3,
  isIntentFailureV3,
  type MasteryIdV3,
  V3_CONTENT_REV_S6,
} from './types';

// ==================== 1. Visual Palette, Scene Composition & Independent Ambient RNG (§3) ====================

export const CAMPFIRE_SCENE_PALETTE_V3 = {
  skyNight: '#080B10',
  fogMist: '#1A232B',
  stoneWall: '#24282A',
  deepShadow: '#0C0D10',
  fireCore: '#FFD18A',
  fireEdge: '#B65322',
  boneWhite: '#D8CEB6',
  darkGold: '#C6A46A',
  /** Reference visual composition ratios (guide, not hard pixel quota) */
  compositionGuidePct: {
    coldDarkEnvironment: 75,
    figuresAndRuinDetails: 15,
    warmFirelight: 7,
    textEmphasis: 3,
  },
  transitionDurationMsRange: [200, 400] as const,
} as const;

export const CAMPFIRE_ARC_ORDER_8_V3: readonly MasteryIdV3[] = [
  'valkyrie_ranger',
  'storm_sorcery',
  'necrotic_artifice',
  'horadric_arcanist',
  'primal_druid',
  'holy_crusader',
  'zealot_penitent',
  'shadow_assassin',
] as const;

export interface CampfirePioneerProfileV3 {
  masteryId: MasteryIdV3;
  arcIndex: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  displayName: string;
  shortName: string;
  orderTitle: string;
  defaultHeroName: string;
  /** Three core gameplay tags derived from ROUTES.md (`三个玩法标签`) */
  gameplayTags: readonly [string, string, string];
  /** Two-line atmospheric vignette (`两行故事，文案示意不作技能承诺`) */
  twoLineStory: readonly [string, string];
  silhouettePropLabel: string;
  accessibleName: string;
  /** Normalized arc standing anchor around central fire (`x=0.50, y=0.72`) */
  arcAnchor: { xFrac: number; yFrac: number };
  /** Out-of-phase breathing offset (`呼吸错相，不齐步`) */
  breathPhaseOffsetRad: number;
  idleGesturePeriodSec: number;
  confirmSoundCue: 'footstep_leather' | 'robe_rustle' | 'armor_clink' | 'chain_clink';
  routeASummary: string;
  routeBSummary: string;
}

export const CAMPFIRE_8_PIONEER_PROFILES_V3: Readonly<Record<MasteryIdV3, CampfirePioneerProfileV3>> = (() => {
  const specs: Array<{
    id: MasteryIdV3;
    arcIndex: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
    tags: [string, string, string];
    story: [string, string];
    prop: string;
    xFrac: number;
    yFrac: number;
    phase: number;
    gestureSec: number;
    cue: CampfirePioneerProfileV3['confirmSoundCue'];
  }> = [
    {
      id: 'valkyrie_ranger',
      arcIndex: 0,
      tags: ['远程攻击', '箭雨投射', '元素转换'],
      story: ['她曾在没有月亮的夜里追逐猎物。', '如今，猎物开始追逐她。'],
      prop: '长弓与羽箭筒剪影',
      xFrac: 0.11,
      yFrac: 0.76,
      phase: 0.0,
      gestureSec: 17,
      cue: 'footstep_leather',
    },
    {
      id: 'storm_sorcery',
      arcIndex: 1,
      tags: ['连锁电弧', '极寒冰火', '法力护盾'],
      story: ['雷暴撕开圣堂穹顶的那一夜，他记住了天火的走向。', '灰烬尚未冷却，指尖已再度结霜。'],
      prop: '法杖与残卷剪影',
      xFrac: 0.21,
      yFrac: 0.68,
      phase: 0.85,
      gestureSec: 21,
      cue: 'robe_rustle',
    },
    {
      id: 'necrotic_artifice',
      arcIndex: 2,
      tags: ['骸骨军团', '瘟疫传播', '尸爆构装'],
      story: ['墓园比活人的城邦更守秩序。', '他捡起碎裂的指骨，替死者排好队列。'],
      prop: '骨杖与魂匣剪影',
      xFrac: 0.31,
      yFrac: 0.62,
      phase: 1.72,
      gestureSec: 23,
      cue: 'robe_rustle',
    },
    {
      id: 'horadric_arcanist',
      arcIndex: 3,
      tags: ['星轨射线', '炉温调控', '奇点倾泻'],
      story: ['旧修会的星盘早已停摆。', '她仍在余烬旁推演下一道不灭刻度。'],
      prop: '星盘与秘典剪影',
      xFrac: 0.41,
      yFrac: 0.58,
      phase: 2.54,
      gestureSec: 19,
      cue: 'robe_rustle',
    },
    {
      id: 'primal_druid',
      arcIndex: 4,
      tags: ['风暴持续场', '狼熊变形', '荒野兽群'],
      story: ['枯树根下还有未死透的脉搏。', '风雪起时，林间的影子会替他开口。'],
      prop: '鹿角杖与披毛剪影',
      xFrac: 0.59,
      yFrac: 0.58,
      phase: 3.31,
      gestureSec: 22,
      cue: 'footstep_leather',
    },
    {
      id: 'holy_crusader',
      arcIndex: 5,
      tags: ['螺旋祝锤', '持盾格挡', '光环裁决'],
      story: ['钟楼坍塌后，誓言再没有回声。', '她把裂盾立在火边，像立起最后一块界碑。'],
      prop: '鸢盾与战锤剪影',
      xFrac: 0.69,
      yFrac: 0.62,
      phase: 4.18,
      gestureSec: 20,
      cue: 'armor_clink',
    },
    {
      id: 'zealot_penitent',
      arcIndex: 6,
      tags: ['双持旋风', '怒气重击', '燃血舍身'],
      story: ['铁链磨平了掌纹，却没磨断呼吸。', '只要血还在烧，残垣下就有人守夜。'],
      prop: '双战斧与锁链剪影',
      xFrac: 0.79,
      yFrac: 0.68,
      phase: 5.03,
      gestureSec: 18,
      cue: 'chain_clink',
    },
    {
      id: 'shadow_assassin',
      arcIndex: 7,
      tags: ['机关哨卫', '三球聚气', '影袭终结'],
      story: ['她习惯站在火光刚好照不到的石缝里。', '等木柴爆裂声落下，刃口已经归鞘。'],
      prop: '双爪与机关匣剪影',
      xFrac: 0.89,
      yFrac: 0.76,
      phase: 5.79,
      gestureSec: 16,
      cue: 'footstep_leather',
    },
  ];

  const out: Partial<Record<MasteryIdV3, CampfirePioneerProfileV3>> = {};
  for (const s of specs) {
    const meta = MASTERY_IDENTITY_CATALOG_V3[s.id];
    const kitA = getRouteKitV3(s.id, 'A');
    const kitB = getRouteKitV3(s.id, 'B');
    out[s.id] = {
      masteryId: s.id,
      arcIndex: s.arcIndex,
      displayName: meta.name,
      shortName: meta.shortName,
      orderTitle: meta.orderTitle,
      defaultHeroName: meta.defaultHero,
      gameplayTags: s.tags,
      twoLineStory: s.story,
      silhouettePropLabel: s.prop,
      accessibleName: `${meta.name}（${meta.orderTitle} · ${s.tags.join(' / ')}）`,
      arcAnchor: { xFrac: s.xFrac, yFrac: s.yFrac },
      breathPhaseOffsetRad: s.phase,
      idleGesturePeriodSec: s.gestureSec,
      confirmSoundCue: s.cue,
      routeASummary: `${kitA.routeTitle}：${kitA.loopSummary}`,
      routeBSummary: `${kitB.routeTitle}：${kitB.loopSummary}`,
    };
  }
  return out as Readonly<Record<MasteryIdV3, CampfirePioneerProfileV3>>;
})();

// ==================== 2. Co-Sourced Scene Hitboxes & Responsive Degradation (§3 & §4, F11–F12) ====================

export const MIN_TOUCH_TARGET_CSS_PX_V3 = 44 as const;

export interface CampfireActorHitboxV3 {
  masteryId: MasteryIdV3;
  arcIndex: number;
  selected: boolean;
  focused: boolean;
  cx: number;
  cy: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  width: number;
  height: number;
  scale: number;
  breathOffsetY: number;
}

export interface CampfireSceneLayoutV3 {
  viewportW: number;
  viewportH: number;
  isNarrowMobile: boolean;
  isLandscapeShort: boolean;
  textZoomPct: number;
  reducedMotion: boolean;
  staticFallbackMode: boolean;
  fireCenter: { x: number; y: number; glowRadius: number };
  bellTowerSilhouette: { x: number; y: number; width: number; height: number };
  actorHitboxes: CampfireActorHitboxV3[];
  ambientState: {
    mistOffsetLayer1Px: number;
    mistOffsetLayer2Px: number;
    emberFlickerAlpha: number;
    rareRavenVisible: boolean;
  };
}

/**
 * Computes co-sourced Canvas & DOM actor coordinates (`场景坐标与命中区同源，缩放、横竖屏变化后重算`).
 * Guarantees every actor control meets `>= 44×44 CSS px`, disables motion/particles when `reducedMotion`,
 * and degrades gracefully to static dark layout when `assetsMissing` (`F11, F12`).
 */
export function computeCampfireSceneLayoutV3(params: {
  viewportW: number;
  viewportH: number;
  selectedMastery: MasteryIdV3;
  focusedMastery?: MasteryIdV3 | null;
  elapsedSec?: number;
  ambientSeed?: number;
  reducedMotion?: boolean;
  assetsMissing?: boolean;
  textZoomPct?: number;
}): CampfireSceneLayoutV3 {
  const w = Math.max(320, Math.round(params.viewportW));
  const h = Math.max(360, Math.round(params.viewportH));
  const isNarrowMobile = w < 640;
  const isLandscapeShort = w >= 560 && h <= 460;
  const reducedMotion = Boolean(params.reducedMotion);
  const staticFallbackMode = Boolean(params.assetsMissing);
  const textZoomPct = Math.max(100, Math.min(200, params.textZoomPct ?? 100));
  const elapsedSec = reducedMotion || staticFallbackMode ? 0 : Math.max(0, params.elapsedSec ?? 0);

  // Independent ambient RNG (`环境随机独立`, never touches DomainSnapshotV3 combat/loot/workshop RNG!)
  const ambientRng = new Xorshift32StreamV3(
    ((params.ambientSeed ?? 0xca4f17e) ^ Math.floor(elapsedSec / 15)) >>> 0 || 0x1701
  );
  const rareRavenRoll = ambientRng.nextFloat();

  const fireX = Math.round(w * 0.5);
  const fireY = Math.round(h * (isLandscapeShort ? 0.66 : isNarrowMobile ? 0.60 : 0.64));
  const glowRadius = Math.round(Math.min(w, h) * 0.34);

  const emberWave =
    reducedMotion || staticFallbackMode
      ? 0.5
      : 0.5 + 0.5 * (0.65 * Math.sin(elapsedSec * 1.15) + 0.35 * Math.sin(elapsedSec * 0.53 + 1.1));

  const hitboxes: CampfireActorHitboxV3[] = CAMPFIRE_ARC_ORDER_8_V3.map((mId, idx) => {
    const prof = CAMPFIRE_8_PIONEER_PROFILES_V3[mId];
    const selected = mId === params.selectedMastery;
    const focused = mId === (params.focusedMastery ?? null);

    // On narrow mobile screens, pull selected pioneer slightly closer & larger (`窄屏放大当前人`)
    let xFrac = prof.arcAnchor.xFrac;
    let yFrac = prof.arcAnchor.yFrac;
    if (isNarrowMobile) {
      // Spread cleanly into two staggered rows around the fire so all 8 keep >= 44x44 non-cramped targets
      const row = idx % 2;
      xFrac = 0.10 + (idx / 7) * 0.80;
      yFrac = row === 0 ? 0.52 : 0.64;
    } else if (isLandscapeShort) {
      yFrac = yFrac * 0.88;
    }

    // Selected pioneer steps toward the firelight (`点击选中并向火边迈步`)
    const stepTowardFireX = selected && !reducedMotion ? (0.5 - xFrac) * 0.14 : selected ? (0.5 - xFrac) * 0.08 : 0;
    const stepTowardFireY = selected ? 0.035 : 0;

    const breathOffsetY =
      reducedMotion || staticFallbackMode
        ? 0
        : Math.round(Math.sin(elapsedSec * 1.4 + prof.breathPhaseOffsetRad) * 2.0 * 10) / 10;

    const cx = Math.round(w * (xFrac + stepTowardFireX));
    const cy = Math.round(h * (yFrac + stepTowardFireY) + breathOffsetY);
    const scale = selected ? (isNarrowMobile ? 1.28 : 1.18) : 1.0;

    const boxW = Math.max(MIN_TOUCH_TARGET_CSS_PX_V3, Math.round((isNarrowMobile ? 46 : 68) * scale));
    const boxH = Math.max(MIN_TOUCH_TARGET_CSS_PX_V3, Math.round((isNarrowMobile ? 64 : 104) * scale));
    const x0 = Math.max(2, Math.min(w - boxW - 2, Math.round(cx - boxW / 2)));
    const y0 = Math.max(2, Math.min(h - boxH - 2, Math.round(cy - boxH * 0.68)));

    return {
      masteryId: mId,
      arcIndex: idx,
      selected,
      focused,
      cx,
      cy,
      x0,
      y0,
      x1: x0 + boxW,
      y1: y0 + boxH,
      width: boxW,
      height: boxH,
      scale,
      breathOffsetY,
    };
  });

  return {
    viewportW: w,
    viewportH: h,
    isNarrowMobile,
    isLandscapeShort,
    textZoomPct,
    reducedMotion,
    staticFallbackMode,
    fireCenter: { x: fireX, y: fireY, glowRadius },
    bellTowerSilhouette: {
      x: Math.round(w * 0.46),
      y: Math.round(h * 0.10),
      width: Math.round(Math.max(48, w * 0.08)),
      height: Math.round(Math.max(90, h * 0.28)),
    },
    actorHitboxes: hitboxes,
    ambientState: {
      mistOffsetLayer1Px: reducedMotion || staticFallbackMode ? 0 : Math.round((elapsedSec * 2.4) % w),
      mistOffsetLayer2Px: reducedMotion || staticFallbackMode ? 0 : Math.round((elapsedSec * 1.1) % w),
      emberFlickerAlpha: Math.round((0.82 + emberWave * 0.14) * 1000) / 1000,
      rareRavenVisible: !reducedMotion && !staticFallbackMode && rareRavenRoll < 0.08,
    },
  };
}

/**
 * Resolves a pointer/touch click `(clientX, clientY)` inside the campfire scene using the exact same
 * `CampfireSceneLayoutV3` hitboxes rendered on DOM & Canvas (`选中与命中一致`, `F11`).
 */
export function hitTestCampfireActorV3(
  layout: CampfireSceneLayoutV3,
  xCssPx: number,
  yCssPx: number
): MasteryIdV3 | null {
  const matches = layout.actorHitboxes.filter(
    b => xCssPx >= b.x0 && xCssPx <= b.x1 && yCssPx >= b.y0 && yCssPx <= b.y1
  );
  if (matches.length === 0) return null;
  matches.sort(
    (a, b) =>
      Math.hypot(xCssPx - (a.x0 + a.x1) / 2, yCssPx - (a.y0 + a.y1) / 2) -
      Math.hypot(xCssPx - (b.x0 + b.x1) / 2, yCssPx - (b.y0 + b.y1) / 2)
  );
  return matches[0].masteryId;
}

// ==================== 3. Name Validation, 56-Pair Preview & Roster Sorting (§2.B & §2.C, F03/F06/F07) ====================

export interface HeroNameValidationResultV3 {
  valid: boolean;
  normalizedName: string;
  reasonCode:
    | 'OK'
    | 'EMPTY_NAME'
    | 'TOO_LONG'
    | 'CONTROL_OR_TAG_CHARS'
    | 'RESERVED_DELIMITER';
  reasonMessageZh: string;
}

export function validateCampfireHeroNameV3(rawInput: string): HeroNameValidationResultV3 {
  const trimmed = String(rawInput ?? '').trim();
  if (trimmed.length === 0) {
    return {
      valid: false,
      normalizedName: '',
      reasonCode: 'EMPTY_NAME',
      reasonMessageZh: '姓名不能为空或仅包含空白字符。',
    };
  }
  const codePointLen = Array.from(trimmed).length;
  if (codePointLen > 18) {
    return {
      valid: false,
      normalizedName: trimmed,
      reasonCode: 'TOO_LONG',
      reasonMessageZh: `姓名长度不能超过 18 个字符（当前 ${codePointLen} 个）。`,
    };
  }
  if (/[\u0000-\u001F\u007F<>]/.test(trimmed)) {
    return {
      valid: false,
      normalizedName: trimmed,
      reasonCode: 'CONTROL_OR_TAG_CHARS',
      reasonMessageZh: '姓名不能包含控制字符或尖括号 `<` / `>`。',
    };
  }
  if (/[:|\\/"]/.test(trimmed)) {
    return {
      valid: false,
      normalizedName: trimmed,
      reasonCode: 'RESERVED_DELIMITER',
      reasonMessageZh: '姓名不能包含存档保留分隔符（`: | \\ / "`）。',
    };
  }
  return {
    valid: true,
    normalizedName: trimmed,
    reasonCode: 'OK',
    reasonMessageZh: '姓名可用。',
  };
}

export interface CampfireOrderedPairPreviewV3 {
  pairKey: OrderedPairKeyV3;
  pairCode: string;
  primaryMastery: MasteryIdV3;
  primaryName: string;
  secondaryMastery: MasteryIdV3;
  secondaryName: string;
  dualClassTitle: string;
  keystoneId: string;
  keystoneName: string;
  coreMechanicOneLiner: string;
  pointPoolsAndThresholdsDetail: {
    primaryMaxHardPoints: 65;
    secondaryMaxHardPoints: 35;
    keystoneUnlockRequirement: string;
    transmutationBranchA: string;
    transmutationBranchB: string;
    isPreviewOnlyZeroAllocated: true;
  };
}

/**
 * Queries core V3 `PAIRS.md` & `ROUTES.md` definitions directly by `MasteryIdV3` (`不按显示名匹配`, `F06`).
 */
export function buildCampfireOrderedPairPreviewV3(
  primaryMastery: MasteryIdV3,
  secondaryMastery: MasteryIdV3
): CampfireOrderedPairPreviewV3 | IntentFailureV3 {
  if (primaryMastery === secondaryMastery) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'secondaryMastery',
      required: `!= ${primaryMastery}`,
      actual: secondaryMastery,
      reason: '副专精不能与主专精相同。',
    };
  }
  const priMeta = MASTERY_IDENTITY_CATALOG_V3[primaryMastery];
  const secMeta = MASTERY_IDENTITY_CATALOG_V3[secondaryMastery];
  if (!priMeta || !secMeta) {
    return {
      ok: false,
      code: 'ILLEGAL',
      field: 'mastery',
      required: 'valid_mastery_id',
      actual: `${String(primaryMastery)}/${String(secondaryMastery)}`,
      reason: '未知专精标识。',
    };
  }
  const ks = getOrderedPairKeystoneV3(primaryMastery, secondaryMastery);
  const transA = SECONDARY_TRANSMUTATION_TABLE_V3[`${secondaryMastery}:A`];
  const transB = SECONDARY_TRANSMUTATION_TABLE_V3[`${secondaryMastery}:B`];
  const dualClassTitle = ks.dualClassTitle;

  return {
    pairKey: ks.pairKey,
    pairCode: ks.pairCode,
    primaryMastery,
    primaryName: priMeta.name,
    secondaryMastery,
    secondaryName: secMeta.name,
    dualClassTitle,
    keystoneId: ks.definitionId,
    keystoneName: ks.name,
    coreMechanicOneLiner: `${ks.name}${ks.mechanismSubtitle ? `（${ks.mechanismSubtitle}）` : ''}：${ks.cellInstruction}（触发节奏：每 3 次深度 0 主修根动作脉冲，组间隔 25F）`,
    pointPoolsAndThresholdsDetail: {
      primaryMaxHardPoints: 65,
      secondaryMaxHardPoints: 35,
      keystoneUnlockRequirement: '主专精硬点 ≥ 10、副专精总硬点 h ≥ 6 且基石槽 k ≥ 1（预览不解锁、不加点）',
      transmutationBranchA: `副修 A 线：剩余原始伤转 ${transA.element}（25%–30%），${transA.inputStatKey} 转译 ${transA.outputKey}（上限 ${transA.capBeforeScale}）`,
      transmutationBranchB: `副修 B 线：剩余原始伤转 ${transB.element}（25%–30%），${transB.inputStatKey} 转译 ${transB.outputKey}（上限 ${transB.capBeforeScale}）`,
      isPreviewOnlyZeroAllocated: true,
    },
  };
}

export type CampfireRosterSortModeV3 = 'level_desc' | 'domain_group' | 'mastery_order';

export interface StableSlotRefV3 {
  domain: DomainIdV3;
  slotId: string;
}

export interface CampfireRosterEntryV3 {
  domain: DomainIdV3;
  slotId: string;
  heroName: string;
  heroNameEscaped: string;
  level: number;
  primaryMastery: MasteryIdV3;
  primaryName: string;
  secondaryMastery: MasteryIdV3 | null;
  secondaryName: string | null;
  dualClassTitle: string;
  modeLabelZh: '普通' | '专家';
  /** Omit unlocked info cleanly (`未解锁信息省略`, §2.A) */
  progressSummaryZh: string;
  difficultyLabelZh: string;
  actNumber: number;
  locationNameZh: string;
  isFallenExpert: boolean;
  hasPendingDangerEvent: boolean;
  pendingDangerSummaryZh: string | null;
  canResume: boolean;
  statusSymbol: string;
  statusLabelZh: string;
}

const DIFF_LABELS_ZH: Record<'normal' | 'nightmare' | 'hell', string> = {
  normal: '普通',
  nightmare: '噩梦',
  hell: '地狱',
};

export function projectSlotToCampfireRosterEntryV3(
  domain: DomainIdV3,
  slot: CharacterSlotV3
): CampfireRosterEntryV3 {
  const priMeta = MASTERY_IDENTITY_CATALOG_V3[slot.primaryMastery];
  const secMeta = slot.secondaryMastery ? MASTERY_IDENTITY_CATALOG_V3[slot.secondaryMastery] : null;
  let dualClassTitle = priMeta.name;
  if (slot.secondaryMastery && slot.secondaryMastery !== slot.primaryMastery) {
    const ks = getOrderedPairKeystoneV3(slot.primaryMastery, slot.secondaryMastery);
    dualClassTitle = ks.dualClassTitle;
  }
  const diff = slot.unlockedDifficulty ?? 'normal';
  const wt = slot.unlockedWorldTier ?? 0;
  const diffLabel =
    diff === 'hell' && wt > 0 ? `地狱·苦痛 WT${wt}` : DIFF_LABELS_ZH[diff];
  const nodeSpec = MAP_NODE_BY_ID_V3[slot.currentMapId] ?? MAP_NODE_BY_ID_V3.D0;
  const actNumber = nodeSpec.act > 0 ? nodeSpec.act : 1;
  const locationNameZh = nodeSpec.displayName;
  const progressParts = [diffLabel, `第${actNumber}幕`, locationNameZh];

  const isFallen = domain === 'expert' && Boolean(slot.frozenByExpertDeath);
  const pendingEv = domain === 'expert' ? (slot.pendingExpertDangerEvent ?? null) : null;
  const hasPendingDanger = !isFallen && Boolean(pendingEv);

  let statusSymbol = '●';
  let statusLabelZh = '待命';
  if (isFallen) {
    statusSymbol = '†';
    statusLabelZh = '已陨落（只读纪念）';
  } else if (hasPendingDanger) {
    statusSymbol = '!';
    statusLabelZh = '危险待决（回现场）';
  } else if (!slot.atSafeZone) {
    statusSymbol = '▸';
    statusLabelZh = '征途中';
  }

  return {
    domain,
    slotId: slot.slotId,
    heroName: slot.heroName,
    heroNameEscaped: escapeHtmlPureV3(slot.heroName),
    level: slot.level,
    primaryMastery: slot.primaryMastery,
    primaryName: priMeta.name,
    secondaryMastery: slot.secondaryMastery,
    secondaryName: secMeta ? secMeta.name : null,
    dualClassTitle,
    modeLabelZh: domain === 'expert' ? '专家' : '普通',
    progressSummaryZh: progressParts.join(' · '),
    difficultyLabelZh: diffLabel,
    actNumber,
    locationNameZh,
    isFallenExpert: isFallen,
    hasPendingDangerEvent: hasPendingDanger,
    pendingDangerSummaryZh: pendingEv
      ? `待决危机：${pendingEv.enemyThreatSummary}（生命 ${Math.round(pendingEv.heroLifeAtHalt)}/${Math.round(pendingEv.heroMaxLife)}）`
      : null,
    canResume: !isFallen,
    statusSymbol,
    statusLabelZh,
  };
}

export function sortCampfireRosterEntriesV3(
  entries: readonly CampfireRosterEntryV3[],
  sortMode: CampfireRosterSortModeV3
): CampfireRosterEntryV3[] {
  const copy = [...entries];
  copy.sort((a, b) => {
    if (sortMode === 'level_desc') {
      if (b.level !== a.level) return b.level - a.level;
      if (a.isFallenExpert !== b.isFallenExpert) return a.isFallenExpert ? 1 : -1;
    } else if (sortMode === 'domain_group') {
      if (a.domain !== b.domain) return a.domain === 'normal' ? -1 : 1;
      if (a.isFallenExpert !== b.isFallenExpert) return a.isFallenExpert ? 1 : -1;
      if (b.level !== a.level) return b.level - a.level;
    } else if (sortMode === 'mastery_order') {
      const idxA = MASTERY_ORDER_V3.indexOf(a.primaryMastery);
      const idxB = MASTERY_ORDER_V3.indexOf(b.primaryMastery);
      if (idxA !== idxB) return idxA - idxB;
      if (b.level !== a.level) return b.level - a.level;
    }
    const domCmp = compareCodePointsV3(a.domain, b.domain);
    if (domCmp !== 0) return domCmp;
    return compareCodePointsV3(a.slotId, b.slotId);
  });
  return copy;
}

// ==================== 4. Campfire State Machine (`F01–F12`) ====================

export type CampfireBootStatusV3 = 'loading' | 'load_error' | 'readonly_recovery' | 'ready';
export type CampfireReadyModeV3 = 'return' | 'roster' | 'first_sight';
export type CampfireWizardStepV3 = 1 | 2 | 3 | 4;

export interface CampfireCreationDraftV3 {
  step: CampfireWizardStepV3;
  primaryMastery: MasteryIdV3;
  secondaryMastery: MasteryIdV3 | null;
  secondaryPoolDetailExpanded: boolean;
  heroNameInput: string;
  targetDomain: DomainIdV3;
  expertPermadeathConfirmed: boolean;
  lastPrimaryChangeClearedSecNotice: string | null;
  lastSubmitErrorReason: string | null;
  dirty: boolean;
}

export interface CampfireCodexSuspendStateV3 {
  suspendedMode: CampfireReadyModeV3;
  draftSnapshot: CampfireCreationDraftV3;
  previewSlotRef: StableSlotRefV3 | null;
  returnFocusKey: string;
  codexSection: string;
  codexSearchQuery: string;
}

export interface CampfireArchiveManagementViewV3 {
  open: boolean;
  /** Strictly false per §2.B (`本设计不授予删档权限，V2 旧档仅按 Q129 保留、备份或导出`) */
  deleteOrWipeAuthorized: false;
  activeDomain: DomainIdV3;
  v3DomainRev: number;
  v3DomainChecksum: string | null;
  v3SharedEconomyScopeZh: string;
  legacyV2ReadOnlyExportAvailable: boolean;
  confirmDialog: null | {
    kind: 'discard_creation_draft' | 'recover_backup_preview';
    defaultFocusButton: 'cancel';
    messageZh: string;
  };
}

export class CampfireHallStateMachineV3 {
  private accountId: string;
  private bootStatus: CampfireBootStatusV3 = 'loading';
  private bootReasonZh: string | null = '正在读取本地先驱档案…';
  private readyMode: CampfireReadyModeV3 = 'first_sight';

  private activeDomain: DomainIdV3 = 'normal';
  private domainSnapshots: Record<DomainIdV3, DomainSnapshotV3 | null> = {
    normal: null,
    expert: null,
  };
  private domainBackupSnapshots: Record<DomainIdV3, DomainSnapshotV3 | null> = {
    normal: null,
    expert: null,
  };

  /** Monotonic epoch preventing stale async domain loads from polluting current domain (`F04`) */
  private domainRequestEpoch = 0;
  /** Single in-flight mutation guard preventing double-click duplicate hero creation (`F09`) */
  private inFlightCommandId: string | null = null;
  private createdSeqCounter = 0;

  private activePlayingSlot: StableSlotRefV3 | null = null;
  private previewSlot: StableSlotRefV3 | null = null;
  private preRosterActiveBackup: { slot: StableSlotRefV3 | null; focusKey: string } | null = null;
  private rosterSortMode: CampfireRosterSortModeV3 = 'level_desc';
  private rosterMenuOpen = false;
  private detailDrawerOpen = false;

  private draft: CampfireCreationDraftV3;
  private codexSuspended: CampfireCodexSuspendStateV3 | null = null;
  private archivePanel: CampfireArchiveManagementViewV3;
  private activeFocusKey = 'campfire:primary_cta';

  /** Isolated advanced sandbox flag — defaults strictly to `false` in formal game (`F07`) */
  private readonly allowIsolatedTestEnvInspection: boolean;

  constructor(params: {
    accountId: string;
    initialDomain?: DomainIdV3;
    allowIsolatedTestEnvInspection?: boolean;
  }) {
    this.accountId = params.accountId;
    this.activeDomain = params.initialDomain ?? 'normal';
    this.allowIsolatedTestEnvInspection = Boolean(params.allowIsolatedTestEnvInspection);
    this.draft = this.createFreshDraft(this.activeDomain, 'valkyrie_ranger');
    this.archivePanel = this.buildArchivePanelState();
  }

  private createFreshDraft(domain: DomainIdV3, pri: MasteryIdV3 = 'valkyrie_ranger'): CampfireCreationDraftV3 {
    const prof = CAMPFIRE_8_PIONEER_PROFILES_V3[pri];
    return {
      step: 1,
      primaryMastery: pri,
      secondaryMastery: null,
      secondaryPoolDetailExpanded: false,
      heroNameInput: prof.defaultHeroName,
      targetDomain: domain,
      expertPermadeathConfirmed: false,
      lastPrimaryChangeClearedSecNotice: null,
      lastSubmitErrorReason: null,
      dirty: false,
    };
  }

  private buildArchivePanelState(): CampfireArchiveManagementViewV3 {
    const snap = this.domainSnapshots[this.activeDomain];
    return {
      open: false,
      deleteOrWipeAuthorized: false,
      activeDomain: this.activeDomain,
      v3DomainRev: snap ? snap.rev : 0,
      v3DomainChecksum: snap ? snap.checksum : null,
      v3SharedEconomyScopeZh:
        this.activeDomain === 'normal'
          ? '普通域：共享仓库、金币、12类材料、符文、宝珠、圣杯点亮、圣典与配方；角色等级、点数与任务独立（Q130）。'
          : '专家域：与普通域完全物理隔离；专家角色永久死亡后冻结角色与随身遗产，保留专家域公共仓库（Q124/Q130）。',
      legacyV2ReadOnlyExportAvailable: true,
      confirmDialog: null,
    };
  }

  get currentEpoch(): number {
    return this.domainRequestEpoch;
  }

  get isInFlight(): boolean {
    return this.inFlightCommandId !== null;
  }

  get focusKey(): string {
    return this.activeFocusKey;
  }

  get isCodexOpenFromCampfire(): boolean {
    return this.codexSuspended !== null;
  }

  /**
   * Begins an asynchronous load or domain switch (`F01`, `F04`).
   * Immediately clears stale domain preview, unsaved drafts, and bumps `domainRequestEpoch` so
   * any late response from an earlier domain request is deterministically dropped (`F04`).
   */
  beginDomainLoad(targetDomain: DomainIdV3): { requestEpoch: number; domain: DomainIdV3 } {
    this.domainRequestEpoch += 1;
    this.activeDomain = targetDomain;
    this.bootStatus = 'loading';
    this.bootReasonZh = `正在读取${targetDomain === 'expert' ? '专家' : '普通'}域档案…`;
    this.previewSlot = null;
    this.rosterMenuOpen = false;
    this.detailDrawerOpen = false;
    this.draft = this.createFreshDraft(targetDomain, 'valkyrie_ranger');
    this.archivePanel = this.buildArchivePanelState();
    return { requestEpoch: this.domainRequestEpoch, domain: targetDomain };
  }

  /**
   * Applies a storage load response ONLY if `requestEpoch === this.domainRequestEpoch` (`F04`).
   * Distinguishes slow loading, load failure, read-only checksum recovery, true empty save,
   * valid vs invalid `lastActiveSlotId`, and memorial-only fallen hardcore state (`F01, F02, F05`).
   */
  applyDomainLoadResponse(params: {
    requestEpoch: number;
    domain: DomainIdV3;
    outcome:
      | {
          status: 'ok' | 'empty' | 'readonly_recovery';
          snapshot: DomainSnapshotV3 | null;
          backupSnapshot: DomainSnapshotV3 | null;
          reason?: string;
        }
      | {
          status: 'load_error';
          reason: string;
        };
    otherDomainSnapshot?: DomainSnapshotV3 | null;
    preferredLastSlot?: StableSlotRefV3 | null;
  }): { accepted: boolean; ignoredStaleEpoch: boolean } {
    if (params.requestEpoch !== this.domainRequestEpoch || params.domain !== this.activeDomain) {
      return { accepted: false, ignoredStaleEpoch: true };
    }

    if (params.outcome.status === 'load_error') {
      this.bootStatus = 'load_error';
      this.bootReasonZh = params.outcome.reason || '读取本地档案失败，未写入任何数据，请重试或导出备份。';
      this.activeFocusKey = 'campfire:btn_retry_load';
      return { accepted: true, ignoredStaleEpoch: false };
    }

    if (params.outcome.status === 'readonly_recovery') {
      this.bootStatus = 'readonly_recovery';
      this.domainSnapshots[params.domain] = params.outcome.snapshot ? deepCloneV3(params.outcome.snapshot) : null;
      this.domainBackupSnapshots[params.domain] = params.outcome.backupSnapshot
        ? deepCloneV3(params.outcome.backupSnapshot)
        : null;
      this.bootReasonZh =
        params.outcome.reason || '检测到存档校验异常，已进入只读恢复模式（不自动覆盖或回空档）。';
      this.activeFocusKey = 'campfire:btn_readonly_recover';
      this.archivePanel = this.buildArchivePanelState();
      return { accepted: true, ignoredStaleEpoch: false };
    }

    // `ok` or `empty`
    this.domainSnapshots[params.domain] = params.outcome.snapshot ? deepCloneV3(params.outcome.snapshot) : null;
    this.domainBackupSnapshots[params.domain] = params.outcome.backupSnapshot
      ? deepCloneV3(params.outcome.backupSnapshot)
      : null;
    if (params.otherDomainSnapshot !== undefined) {
      const otherDom: DomainIdV3 = params.domain === 'normal' ? 'expert' : 'normal';
      this.domainSnapshots[otherDom] = params.otherDomainSnapshot ? deepCloneV3(params.otherDomainSnapshot) : null;
    }

    this.bootStatus = 'ready';
    this.bootReasonZh = null;
    this.archivePanel = this.buildArchivePanelState();

    const allEntries = this.collectRosterEntriesForActiveView();
    if (allEntries.length === 0) {
      // True empty archive -> enter `first_sight` (`只有真空档直接选人`, `F01`)
      this.readyMode = 'first_sight';
      this.activePlayingSlot = null;
      this.previewSlot = null;
      this.draft = this.createFreshDraft(this.activeDomain, 'valkyrie_ranger');
      this.activeFocusKey = 'campfire:actor:valkyrie_ranger';
      return { accepted: true, ignoredStaleEpoch: false };
    }

    const aliveEntries = allEntries.filter(e => e.canResume);
    if (aliveEntries.length === 0) {
      // Only fallen hardcore characters exist -> show memorial roster + create entry (`仅有陨落角色时先展示纪念名册和创建入口`, `F05`)
      this.readyMode = 'roster';
      this.activePlayingSlot = null;
      this.previewSlot = { domain: allEntries[0].domain, slotId: allEntries[0].slotId };
      this.activeFocusKey = 'campfire:btn_open_create_from_memorial';
      return { accepted: true, ignoredStaleEpoch: false };
    }

    // Check explicit preferredLastSlot or snapshot.account.lastActiveSlotId (`F02`)
    const curSnap = this.domainSnapshots[this.activeDomain];
    const candidateRef: StableSlotRefV3 | null =
      params.preferredLastSlot ??
      (curSnap?.account.lastActiveSlotId
        ? { domain: this.activeDomain, slotId: curSnap.account.lastActiveSlotId }
        : null);

    const matchedLast = candidateRef
      ? aliveEntries.find(e => e.domain === candidateRef.domain && e.slotId === candidateRef.slotId)
      : undefined;

    if (matchedLast) {
      // Valid last active pioneer -> Return (`A · 归来`), 1 click to continue (`F02`)
      this.readyMode = 'return';
      this.activePlayingSlot = { domain: matchedLast.domain, slotId: matchedLast.slotId };
      this.previewSlot = { domain: matchedLast.domain, slotId: matchedLast.slotId };
      this.activeFocusKey = 'campfire:btn_continue_journey';
    } else {
      // Missing or invalid/fallen lastActiveSlot -> enter Roster (`失效时回名册，不偷换角色`, `F02`)
      this.readyMode = 'roster';
      this.activePlayingSlot = null;
      this.previewSlot = { domain: aliveEntries[0].domain, slotId: aliveEntries[0].slotId };
      this.activeFocusKey = `campfire:roster:${aliveEntries[0].domain}:${aliveEntries[0].slotId}`;
    }

    return { accepted: true, ignoredStaleEpoch: false };
  }

  private collectRosterEntriesForActiveView(): CampfireRosterEntryV3[] {
    const out: CampfireRosterEntryV3[] = [];
    const snap = this.domainSnapshots[this.activeDomain];
    if (snap) {
      for (const slot of Object.values(snap.slots)) {
        out.push(projectSlotToCampfireRosterEntryV3(snap.domain, slot));
      }
    }
    return sortCampfireRosterEntriesV3(out, this.rosterSortMode);
  }

  // ==================== Mode B: Roster Operations (`F03, F05`) ====================

  openRosterDrawer(): void {
    if (this.bootStatus !== 'ready') return;
    this.preRosterActiveBackup = {
      slot: this.activePlayingSlot ? { ...this.activePlayingSlot } : null,
      focusKey: this.activeFocusKey,
    };
    this.readyMode = 'roster';
    const entries = this.collectRosterEntriesForActiveView();
    if (!this.previewSlot && entries.length > 0) {
      this.previewSlot = { domain: entries[0].domain, slotId: entries[0].slotId };
    }
    if (this.previewSlot) {
      this.activeFocusKey = `campfire:roster:${this.previewSlot.domain}:${this.previewSlot.slotId}`;
    }
  }

  setRosterSortMode(mode: CampfireRosterSortModeV3): CampfireRosterEntryV3[] {
    this.rosterSortMode = mode;
    this.rosterMenuOpen = false;
    const sorted = this.collectRosterEntriesForActiveView();
    // Preserve selection strictly by `{ domain, slotId }`, never row index (`排序后按域与槽 ID 保持选中，不按行号记忆`, `F03`)
    if (this.previewSlot) {
      const stillExists = sorted.some(
        e => e.domain === this.previewSlot!.domain && e.slotId === this.previewSlot!.slotId
      );
      if (!stillExists) {
        this.previewSlot = sorted[0] ? { domain: sorted[0].domain, slotId: sorted[0].slotId } : null;
      }
    }
    return sorted;
  }

  /**
   * Preview-only selection (`单击、轻触或方向键只更新预览，人物走近火光；点「继续征途」才切换实际角色`, `F03`).
   * Mutates ZERO save data, ZERO active character slot, ZERO logic RNG, ZERO battle clock!
   */
  previewRosterSlot(domain: DomainIdV3, slotId: string): IntentFailureV3 | { ok: true; entry: CampfireRosterEntryV3 } {
    if (domain !== this.activeDomain) {
      return {
        ok: false,
        code: 'DOMAIN',
        field: 'domain',
        required: this.activeDomain,
        actual: domain,
        reason: '请先切换至对应域再查看该先驱档案。',
      };
    }
    const snap = this.domainSnapshots[domain];
    const slot = snap?.slots[slotId];
    if (!snap || !slot) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: 'slotId',
        required: 'existing_slot',
        actual: slotId,
        reason: '目标先驱槽不存在。',
      };
    }
    this.previewSlot = { domain, slotId };
    this.activeFocusKey = `campfire:roster:${domain}:${slotId}`;
    return { ok: true, entry: projectSlotToCampfireRosterEntryV3(domain, slot) };
  }

  cancelRosterSelection(): void {
    if (this.preRosterActiveBackup) {
      this.previewSlot = this.preRosterActiveBackup.slot ? { ...this.preRosterActiveBackup.slot } : null;
      this.activeFocusKey = this.preRosterActiveBackup.focusKey;
      if (this.activePlayingSlot) {
        this.readyMode = 'return';
      }
      this.preRosterActiveBackup = null;
    }
  }

  /**
   * Confirms `继续征途` for the currently previewed or active hero (`F02, F03, F05`).
   * Blocks fallen hardcore characters (`只读，不可继续、复活或转移遗产`), and if an expert slot has a
   * persisted `pendingExpertDangerEvent`, returns `resumedPendingDangerEvent` without advancing or re-rolling!
   */
  async confirmContinueJourney(params: {
    storagePort?: IV3DomainStoragePort;
  } = {}): Promise<
    | {
        ok: true;
        activeSlot: StableSlotRefV3;
        entry: CampfireRosterEntryV3;
        resumedPendingDangerEvent: CharacterSlotV3['pendingExpertDangerEvent'];
        soundCue: CampfirePioneerProfileV3['confirmSoundCue'];
      }
    | IntentFailureV3
  > {
    if (this.bootStatus !== 'ready') {
      return {
        ok: false,
        code: 'UNSAFE',
        field: 'bootStatus',
        required: 'ready',
        actual: this.bootStatus,
        reason: '当前处于加载或只读恢复状态，不可直接启程。',
      };
    }
    const target = this.readyMode === 'return' ? this.activePlayingSlot : this.previewSlot;
    if (!target) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: 'previewSlot',
        required: 'selected_slot',
        actual: null,
        reason: '请先在名册中选择一位可继续征途的先驱。',
      };
    }
    const snap = this.domainSnapshots[target.domain];
    const slot = snap?.slots[target.slotId];
    if (!snap || !slot) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: 'slotId',
        required: 'existing_slot',
        actual: target.slotId,
        reason: '所选先驱档案不存在。',
      };
    }
    if (target.domain === 'expert' && slot.frozenByExpertDeath) {
      return {
        ok: false,
        code: 'UNSAFE',
        field: `slots.${target.slotId}.frozenByExpertDeath`,
        required: false,
        actual: true,
        reason: '已陨落的专家先驱为英灵只读档案，不可继续征途、复活或抽回随身遗产。',
      };
    }

    this.activePlayingSlot = { ...target };
    this.previewSlot = { ...target };
    this.preRosterActiveBackup = null;
    this.readyMode = 'return';

    // Update `account.lastActiveSlotId` if changed and storagePort provided (without altering slot combat/RNG!)
    if (params.storagePort && snap.account.lastActiveSlotId !== target.slotId) {
      const nextSnap = deepCloneV3(snap);
      nextSnap.rev = snap.rev + 1;
      nextSnap.account.lastActiveSlotId = target.slotId;
      const commitRes = await params.storagePort.commitDomainSnapshot(
        this.accountId,
        target.domain,
        snap.rev,
        nextSnap
      );
      if (!isIntentFailureV3(commitRes)) {
        this.domainSnapshots[target.domain] = deepCloneV3(commitRes.snapshot);
      }
    } else {
      snap.account.lastActiveSlotId = target.slotId;
    }

    const prof = CAMPFIRE_8_PIONEER_PROFILES_V3[slot.primaryMastery];
    return {
      ok: true,
      activeSlot: { ...target },
      entry: projectSlotToCampfireRosterEntryV3(target.domain, slot),
      resumedPendingDangerEvent: slot.pendingExpertDangerEvent ?? null,
      soundCue: prof.confirmSoundCue,
    };
  }

  // ==================== Mode C: 4-Step Creation Wizard (`F06, F07, F08, F09`) ====================

  openFirstSightCreationWizard(): void {
    if (this.bootStatus !== 'ready') return;
    this.readyMode = 'first_sight';
    this.draft = this.createFreshDraft(this.activeDomain, 'valkyrie_ranger');
    this.activeFocusKey = 'campfire:actor:valkyrie_ranger';
  }

  /**
   * Step 1: Preview/select primary pioneer (`选中不创建。改主修后清除不合法的副修并说明`, `F06`).
   */
  selectDraftPrimaryMastery(masteryId: MasteryIdV3, advanceToStep2 = false): {
    draft: CampfireCreationDraftV3;
    clearedIllegalSecondary: boolean;
  } {
    const prevPri = this.draft.primaryMastery;
    const prevNameWasDefault =
      this.draft.heroNameInput === CAMPFIRE_8_PIONEER_PROFILES_V3[prevPri].defaultHeroName;
    this.draft.primaryMastery = masteryId;
    if (prevNameWasDefault) {
      this.draft.heroNameInput = CAMPFIRE_8_PIONEER_PROFILES_V3[masteryId].defaultHeroName;
    }
    let clearedIllegalSecondary = false;
    if (this.draft.secondaryMastery === masteryId) {
      this.draft.secondaryMastery = null;
      this.draft.lastPrimaryChangeClearedSecNotice = `主专精已更换为「${CAMPFIRE_8_PIONEER_PROFILES_V3[masteryId].displayName}」，原同名副专精已自动清除，请重新选择副专精。`;
      clearedIllegalSecondary = true;
    } else {
      this.draft.lastPrimaryChangeClearedSecNotice = null;
    }
    this.draft.dirty = true;
    this.activeFocusKey = `campfire:actor:${masteryId}`;
    if (advanceToStep2) {
      this.draft.step = 2;
      this.activeFocusKey = 'campfire:wizard:step2_secondary';
    }
    return { draft: deepCloneV3(this.draft), clearedIllegalSecondary };
  }

  /**
   * Step 2: Select secondary mastery among remaining 7 (`56 对名称与机制同核心，无同修、无加点`, `F06`).
   */
  selectDraftSecondaryMastery(
    secondaryId: MasteryIdV3,
    advanceToStep3 = false
  ): IntentFailureV3 | { ok: true; preview: CampfireOrderedPairPreviewV3; draft: CampfireCreationDraftV3 } {
    const preview = buildCampfireOrderedPairPreviewV3(this.draft.primaryMastery, secondaryId);
    if ('ok' in preview && preview.ok === false) {
      return preview;
    }
    this.draft.secondaryMastery = secondaryId;
    this.draft.lastPrimaryChangeClearedSecNotice = null;
    this.draft.dirty = true;
    this.activeFocusKey = `campfire:sec:${secondaryId}`;
    if (advanceToStep3) {
      this.draft.step = 3;
      this.activeFocusKey = 'campfire:inp_hero_name';
    }
    return {
      ok: true,
      preview: preview as CampfireOrderedPairPreviewV3,
      draft: deepCloneV3(this.draft),
    };
  }

  goToWizardStep(step: CampfireWizardStepV3): IntentFailureV3 | { ok: true; step: CampfireWizardStepV3 } {
    if (step === 2 && !this.draft.primaryMastery) {
      return {
        ok: false,
        code: 'ILLEGAL',
        field: 'primaryMastery',
        required: 'selected_primary',
        actual: null,
        reason: '请先选择一位主专精先驱。',
      };
    }
    if (step >= 3) {
      if (!this.draft.secondaryMastery || this.draft.secondaryMastery === this.draft.primaryMastery) {
        return {
          ok: false,
          code: 'ILLEGAL',
          field: 'secondaryMastery',
          required: 'valid_distinct_secondary',
          actual: this.draft.secondaryMastery,
          reason: '请先在其余七大修会中选择合法的副专精。',
        };
      }
    }
    if (step === 4) {
      const nameCheck = validateCampfireHeroNameV3(this.draft.heroNameInput);
      if (!nameCheck.valid) {
        return {
          ok: false,
          code: 'ILLEGAL',
          field: 'heroName',
          required: 'valid_hero_name',
          actual: this.draft.heroNameInput,
          reason: nameCheck.reasonMessageZh,
        };
      }
      if (this.draft.targetDomain === 'expert' && !this.draft.expertPermadeathConfirmed) {
        return {
          ok: false,
          code: 'UNSAFE',
          field: 'expertPermadeathConfirmed',
          required: true,
          actual: false,
          reason: '专家模式存在永久死亡，必须先勾选独立永久死亡确认项。',
        };
      }
    }
    this.draft.step = step;
    return { ok: true, step };
  }

  /**
   * Step 3: Name input & Normal/Expert mode selection (`改模式重验资格、撤销旧确认`, `F07`).
   */
  updateDraftNameAndMode(params: {
    heroNameInput?: string;
    targetDomain?: DomainIdV3;
    expertPermadeathConfirmed?: boolean;
  }): {
    nameValidation: HeroNameValidationResultV3;
    revokedExpertConfirmation: boolean;
    draft: CampfireCreationDraftV3;
  } {
    let revokedExpertConfirmation = false;
    if (params.heroNameInput !== undefined) {
      this.draft.heroNameInput = params.heroNameInput;
      this.draft.dirty = true;
    }
    if (params.targetDomain !== undefined && params.targetDomain !== this.draft.targetDomain) {
      this.draft.targetDomain = params.targetDomain;
      // Switching mode ALWAYS revokes previous expert permadeath confirmation (`改模式重验资格、撤销旧确认`, `F07`)
      if (this.draft.expertPermadeathConfirmed) {
        revokedExpertConfirmation = true;
      }
      this.draft.expertPermadeathConfirmed = false;
      this.draft.dirty = true;
    }
    if (params.expertPermadeathConfirmed !== undefined && params.targetDomain === undefined) {
      this.draft.expertPermadeathConfirmed =
        this.draft.targetDomain === 'expert' ? Boolean(params.expertPermadeathConfirmed) : false;
      this.draft.dirty = true;
    }
    const nameValidation = validateCampfireHeroNameV3(this.draft.heroNameInput);
    return {
      nameValidation,
      revokedExpertConfirmation,
      draft: deepCloneV3(this.draft),
    };
  }

  /**
   * Inspects advanced Lv.88 sandbox entry rules (`旧 Lv.88 速测只在获准的独立测试环境经高级入口访问，不向正式域发放资源`, `F07`).
   */
  inspectAdvancedSandboxEntry(): {
    visibleInFormalCreation: false;
    accessibleInCurrentEnv: boolean;
    grantsAssetsToFormalDomains: false;
    isolatedNamespacePrefix: string | null;
    reasonZh: string;
  } {
    return {
      visibleInFormalCreation: false,
      accessibleInCurrentEnv: this.allowIsolatedTestEnvInspection,
      grantsAssetsToFormalDomains: false,
      isolatedNamespacePrefix: this.allowIsolatedTestEnvInspection
        ? `pd:v3-dev-sandbox:${this.accountId}:isolated`
        : null,
      reasonZh: this.allowIsolatedTestEnvInspection
        ? '独立测试沙盒入口（与正式普通/专家域物理隔离，零共享资产写入）。'
        : '正式游戏环境已关闭 Lv.88 速测入口，开荒指引请查阅圣典。',
    };
  }

  /**
   * Step 4 ONLY: Atomic `点燃篝火` character creation (`仅此步提交创建，成功落盘后火光升起、转入游戏`, `F09`).
   * Enforces:
   *  - Step === 4
   *  - Single in-flight lock (`双击创建至多一份新档`)
   *  - `STALE` revision detection when another tab updated the domain (`另一端改版：过期重读后重新确认`)
   *  - `IO` failure rollback (`模拟落盘失败：失败无半档、无重复资产、保留可重试草稿、不播成功动画`)
   *  - Formal Lv.1 creation grants 0 sandbox uniques/runes/gold (`正式开局无沙盒资产`, `F07`)
   */
  async submitIgniteCampfireCreation(params: {
    storagePort: IV3DomainStoragePort;
    registry: DefinitionRegistryV3;
    newSlotId?: string;
  }): Promise<
    | {
        ok: true;
        createdSlotId: string;
        domain: DomainIdV3;
        committedRev: number;
        playIgnitionTransition: true;
        snapshot: DomainSnapshotV3;
      }
    | (IntentFailureV3 & { playIgnitionTransition: false; draftPreserved: true })
  > {
    const failWithDraft = (err: IntentFailureV3) => {
      this.draft.lastSubmitErrorReason = err.reason;
      return { ...err, playIgnitionTransition: false as const, draftPreserved: true as const };
    };

    if (this.inFlightCommandId !== null) {
      return failWithDraft({
        ok: false,
        code: 'OCCUPIED',
        field: 'inFlightCommandId',
        required: null,
        actual: this.inFlightCommandId,
        reason: '上一笔建角请求仍在提交中，已阻止重复创建。',
      });
    }

    if (this.draft.step !== 4) {
      return failWithDraft({
        ok: false,
        code: 'ILLEGAL',
        field: 'draft.step',
        required: 4,
        actual: this.draft.step,
        reason: '仅可在第四步「点燃篝火」汇总确认后提交创建。',
      });
    }

    const nameCheck = validateCampfireHeroNameV3(this.draft.heroNameInput);
    if (!nameCheck.valid) {
      return failWithDraft({
        ok: false,
        code: 'ILLEGAL',
        field: 'heroName',
        required: 'valid_hero_name',
        actual: this.draft.heroNameInput,
        reason: nameCheck.reasonMessageZh,
      });
    }

    if (!this.draft.secondaryMastery || this.draft.secondaryMastery === this.draft.primaryMastery) {
      return failWithDraft({
        ok: false,
        code: 'ILLEGAL',
        field: 'secondaryMastery',
        required: `!= ${this.draft.primaryMastery}`,
        actual: this.draft.secondaryMastery,
        reason: '副专精未选择或与主专精冲突。',
      });
    }

    if (this.draft.targetDomain === 'expert' && !this.draft.expertPermadeathConfirmed) {
      return failWithDraft({
        ok: false,
        code: 'UNSAFE',
        field: 'expertPermadeathConfirmed',
        required: true,
        actual: false,
        reason: '专家模式必须先确认永久死亡条款。',
      });
    }

    const targetDomain = this.draft.targetDomain;
    const cachedSnap = this.domainSnapshots[targetDomain];
    if (!cachedSnap) {
      return failWithDraft({
        ok: false,
        code: 'IO',
        field: 'domainSnapshot',
        required: 'loaded_snapshot',
        actual: null,
        reason: '目标域尚未加载完成，请先切换到该域读取最新状态。',
      });
    }

    this.createdSeqCounter += 1;
    const cmdId = `cmd_campfire_create_${targetDomain}_r${cachedSnap.rev}_${this.createdSeqCounter}`;
    const slotId =
      params.newSlotId ??
      `hero_${targetDomain}_${sha256HexV3(`${cmdId}:${nameCheck.normalizedName}`).slice(0, 10)}`;

    this.inFlightCommandId = cmdId;
    try {
      const commitRes = await commitIntentV3(
        params.storagePort,
        this.accountId,
        {
          domain: targetDomain,
          slot: null,
          expectedRev: cachedSnap.rev,
          commandId: cmdId,
          kind: 'create_slot',
          args: {
            slotId,
            heroName: nameCheck.normalizedName,
            primaryMastery: this.draft.primaryMastery,
            secondaryMastery: this.draft.secondaryMastery,
            routeBranch: 'A',
            secRouteBranch: 'A',
          },
        },
        params.registry
      );

      if (isIntentFailureV3(commitRes)) {
        // On `STALE`, automatically re-read latest domain snapshot so user can review & re-confirm (`过期重读后重新确认`, `F09`)
        if (commitRes.code === 'STALE') {
          const reloaded = await params.storagePort.loadDomainSnapshot(this.accountId, targetDomain);
          if (reloaded.status === 'ok' && reloaded.snapshot) {
            this.domainSnapshots[targetDomain] = deepCloneV3(reloaded.snapshot);
          }
        }
        return failWithDraft(commitRes);
      }

      // Initialize S6 starter metadata (`freeRespecsRemaining = 1`, `lastActiveSlotId = slotId`) atomically if needed
      const postSnap = deepCloneV3(commitRes.snapshot);
      postSnap.contentRev = V3_CONTENT_REV_S6;
      postSnap.account.lastActiveSlotId = slotId;
      if (postSnap.slots[slotId]) {
        postSnap.slots[slotId].freeRespecsRemaining = 1;
        postSnap.slots[slotId].beltPotions = { rejuv: 2, heal: 4, mana: 4, tpScrolls: 3 };
      }
      this.domainSnapshots[targetDomain] = postSnap;
      this.activeDomain = targetDomain;
      this.activePlayingSlot = { domain: targetDomain, slotId };
      this.previewSlot = { domain: targetDomain, slotId };
      this.readyMode = 'return';
      this.draft.dirty = false;
      this.draft.lastSubmitErrorReason = null;
      this.archivePanel = this.buildArchivePanelState();

      return {
        ok: true,
        createdSlotId: slotId,
        domain: targetDomain,
        committedRev: commitRes.committedRev,
        playIgnitionTransition: true,
        snapshot: deepCloneV3(postSnap),
      };
    } finally {
      this.inFlightCommandId = null;
    }
  }

  // ==================== Codex Round-Trip Without Active Hero (`F08`) ====================

  openStaticCodexFromCampfire(params: {
    registry: DefinitionRegistryV3;
    initialQuery?: string;
    section?: string;
  }) {
    this.codexSuspended = {
      suspendedMode: this.readyMode,
      draftSnapshot: deepCloneV3(this.draft),
      previewSlotRef: this.previewSlot ? { ...this.previewSlot } : null,
      returnFocusKey: this.activeFocusKey,
      codexSection: params.section ?? 'mastery_pairs',
      codexSearchQuery: params.initialQuery ?? '',
    };
    const staticReadModel = buildPage16MasteryCodexReadModelV3({
      contentRev: V3_CONTENT_REV_S6,
    });
    const searchHits = params.initialQuery
      ? searchPage16MasteryCodexV3(params.initialQuery)
      : [];
    return {
      staticReadModel,
      searchHits,
      hasFakeCharacterLevel: staticReadModel.hasCharacterContext || staticReadModel.boundHeroSummary !== null,
    };
  }

  returnFromCodexToCampfire(): {
    restoredMode: CampfireReadyModeV3;
    restoredStep: CampfireWizardStepV3;
    restoredDraft: CampfireCreationDraftV3;
    restoredFocusKey: string;
  } | null {
    if (!this.codexSuspended) return null;
    const sus = this.codexSuspended;
    this.codexSuspended = null;
    this.readyMode = sus.suspendedMode;
    this.draft = deepCloneV3(sus.draftSnapshot);
    this.previewSlot = sus.previewSlotRef ? { ...sus.previewSlotRef } : null;
    this.activeFocusKey = sus.returnFocusKey;
    return {
      restoredMode: this.readyMode,
      restoredStep: this.draft.step,
      restoredDraft: deepCloneV3(this.draft),
      restoredFocusKey: this.activeFocusKey,
    };
  }

  // ==================== Archive Management & Layered `Esc` Unwinding (`F10`) ====================

  openArchiveManagementPanel(): CampfireArchiveManagementViewV3 {
    this.archivePanel = {
      ...this.buildArchivePanelState(),
      open: true,
    };
    this.activeFocusKey = 'campfire:archive:btn_close';
    return deepCloneV3(this.archivePanel);
  }

  openArchiveRecoveryConfirmDialog(): CampfireArchiveManagementViewV3 {
    this.archivePanel.open = true;
    this.archivePanel.confirmDialog = {
      kind: 'recover_backup_preview',
      defaultFocusButton: 'cancel',
      messageZh: '将以只读预览方式校验上一有效备份，不会删除现有存档或覆盖 V2 历史库。',
    };
    this.activeFocusKey = 'campfire:archive:confirm_cancel';
    return deepCloneV3(this.archivePanel);
  }

  /**
   * Handles `Esc` key unwinding strictly one layer at a time (`F10`):
   *  1. Dangerous / draft-leave confirm dialog -> closes dialog (default cancel, zero mutation)
   *  2. Archive management panel -> closes panel, restores trigger focus
   *  3. Detail drawer / roster sort menu -> closes drawer/menu
   *  4. Codex opened from Campfire -> returns to Campfire restoring exact step/draft/focus
   *  5. First-Sight wizard with dirty draft & existing resumable hero -> prompts draft discard confirm first
   *  6. Roster drawer with active hero -> cancels preview & returns to `return` mode
   *  7. Return mode with active alive hero -> closes Campfire hall back to active hero
   *  8. No playable hero (`empty` or `only fallen hardcore` or `readonly_recovery`) -> blocks closing into empty battlefield!
   */
  handleEscapeKey(params: { isTypingInNameInput?: boolean } = {}): {
    consumed: boolean;
    unwoundLayer:
      | 'typing_input_blur'
      | 'confirm_dialog'
      | 'archive_management'
      | 'detail_or_sort_menu'
      | 'codex_return'
      | 'prompt_discard_draft'
      | 'wizard_back_to_return'
      | 'roster_cancel'
      | 'close_campfire_to_game'
      | 'blocked_no_playable_hero';
    campfireRemainOpen: boolean;
  } {
    if (params.isTypingInNameInput) {
      return {
        consumed: true,
        unwoundLayer: 'typing_input_blur',
        campfireRemainOpen: true,
      };
    }
    if (this.archivePanel.confirmDialog) {
      const wasDiscardPrompt = this.archivePanel.confirmDialog.kind === 'discard_creation_draft';
      this.archivePanel.confirmDialog = null;
      this.activeFocusKey = wasDiscardPrompt
        ? 'campfire:inp_hero_name'
        : 'campfire:archive:btn_close';
      return {
        consumed: true,
        unwoundLayer: 'confirm_dialog',
        campfireRemainOpen: true,
      };
    }
    if (this.archivePanel.open) {
      this.archivePanel.open = false;
      this.activeFocusKey = 'campfire:btn_archive_manage';
      return {
        consumed: true,
        unwoundLayer: 'archive_management',
        campfireRemainOpen: true,
      };
    }
    if (this.detailDrawerOpen || this.rosterMenuOpen) {
      this.detailDrawerOpen = false;
      this.rosterMenuOpen = false;
      return {
        consumed: true,
        unwoundLayer: 'detail_or_sort_menu',
        campfireRemainOpen: true,
      };
    }
    if (this.codexSuspended) {
      this.returnFromCodexToCampfire();
      return {
        consumed: true,
        unwoundLayer: 'codex_return',
        campfireRemainOpen: true,
      };
    }
    if (this.readyMode === 'first_sight' && this.activePlayingSlot) {
      if (this.draft.dirty) {
        this.archivePanel.confirmDialog = {
          kind: 'discard_creation_draft',
          defaultFocusButton: 'cancel',
          messageZh: '当前尚有未点燃的建角草稿，确定放弃草稿并返回已有先驱吗？',
        };
        this.activeFocusKey = 'campfire:confirm_discard_cancel';
        return {
          consumed: true,
          unwoundLayer: 'prompt_discard_draft',
          campfireRemainOpen: true,
        };
      }
      this.readyMode = 'return';
      this.activeFocusKey = 'campfire:btn_continue_journey';
      return {
        consumed: true,
        unwoundLayer: 'wizard_back_to_return',
        campfireRemainOpen: true,
      };
    }
    if (this.readyMode === 'roster' && this.activePlayingSlot) {
      this.cancelRosterSelection();
      return {
        consumed: true,
        unwoundLayer: 'roster_cancel',
        campfireRemainOpen: true,
      };
    }
    if (
      this.bootStatus === 'ready' &&
      this.activePlayingSlot &&
      this.canSlotEnterLiveGame(this.activePlayingSlot)
    ) {
      return {
        consumed: true,
        unwoundLayer: 'close_campfire_to_game',
        campfireRemainOpen: false,
      };
    }
    return {
      consumed: true,
      unwoundLayer: 'blocked_no_playable_hero',
      campfireRemainOpen: true,
    };
  }

  confirmDiscardDraftAndReturn(): boolean {
    if (this.archivePanel.confirmDialog?.kind !== 'discard_creation_draft') return false;
    this.archivePanel.confirmDialog = null;
    this.draft = this.createFreshDraft(this.activeDomain, 'valkyrie_ranger');
    if (this.activePlayingSlot) {
      this.readyMode = 'return';
      this.activeFocusKey = 'campfire:btn_continue_journey';
    }
    return true;
  }

  private canSlotEnterLiveGame(ref: StableSlotRefV3): boolean {
    const snap = this.domainSnapshots[ref.domain];
    const sl = snap?.slots[ref.slotId];
    if (!sl) return false;
    if (ref.domain === 'expert' && sl.frozenByExpertDeath) return false;
    return true;
  }

  // ==================== Read-Only Projection Snapshot for UI Rendering ====================

  buildReadModel(viewport: {
    width: number;
    height: number;
    elapsedSec?: number;
    reducedMotion?: boolean;
    assetsMissing?: boolean;
    textZoomPct?: number;
  }) {
    const rosterEntries = this.bootStatus === 'ready' ? this.collectRosterEntriesForActiveView() : [];
    const activeEntry =
      this.activePlayingSlot
        ? rosterEntries.find(
            e => e.domain === this.activePlayingSlot!.domain && e.slotId === this.activePlayingSlot!.slotId
          ) ?? null
        : null;
    const previewEntry =
      this.previewSlot
        ? rosterEntries.find(
            e => e.domain === this.previewSlot!.domain && e.slotId === this.previewSlot!.slotId
          ) ?? null
        : activeEntry;

    const highlightedMastery: MasteryIdV3 =
      this.readyMode === 'first_sight'
        ? this.draft.primaryMastery
        : previewEntry?.primaryMastery ?? 'valkyrie_ranger';

    const sceneLayout = computeCampfireSceneLayoutV3({
      viewportW: viewport.width,
      viewportH: viewport.height,
      selectedMastery: highlightedMastery,
      elapsedSec: viewport.elapsedSec,
      reducedMotion: viewport.reducedMotion,
      assetsMissing: viewport.assetsMissing,
      textZoomPct: viewport.textZoomPct,
    });

    const pairPreview =
      this.draft.secondaryMastery && this.draft.secondaryMastery !== this.draft.primaryMastery
        ? buildCampfireOrderedPairPreviewV3(this.draft.primaryMastery, this.draft.secondaryMastery)
        : null;

    return {
      envelope: {
        revision: V3_CONTENT_REV_S6,
        loading: this.bootStatus === 'loading',
        reason: this.bootReasonZh,
        sourceIds: [`domain:${this.activeDomain}`, `epoch:${this.domainRequestEpoch}`],
      },
      bootStatus: this.bootStatus,
      readyMode: this.readyMode,
      activeDomain: this.activeDomain,
      domainRequestEpoch: this.domainRequestEpoch,
      inFlight: this.isInFlight,
      focusKey: this.activeFocusKey,
      hasTutorialWall: false as const,
      hasMechanismNumberWall: false as const,
      hasWipeSaveButton: false as const,
      hasFormalSandbox88Button: false as const,
      highlightedPioneer: CAMPFIRE_8_PIONEER_PROFILES_V3[highlightedMastery],
      all8Pioneers: CAMPFIRE_ARC_ORDER_8_V3.map(id => CAMPFIRE_8_PIONEER_PROFILES_V3[id]),
      activeHeroSummary: activeEntry,
      previewHeroSummary: previewEntry,
      roster: {
        sortMode: this.rosterSortMode,
        entries: rosterEntries,
        onlyFallenMemorial: rosterEntries.length > 0 && rosterEntries.every(e => !e.canResume),
      },
      wizard: {
        draft: deepCloneV3(this.draft),
        nameValidation: validateCampfireHeroNameV3(this.draft.heroNameInput),
        availableSecondaries: CAMPFIRE_ARC_ORDER_8_V3.filter(id => id !== this.draft.primaryMastery).map(
          id => CAMPFIRE_8_PIONEER_PROFILES_V3[id]
        ),
        orderedPairPreview:
          pairPreview && !('ok' in pairPreview && pairPreview.ok === false)
            ? (pairPreview as CampfireOrderedPairPreviewV3)
            : null,
      },
      archiveManagement: deepCloneV3(this.archivePanel),
      sceneLayout,
    };
  }
}
