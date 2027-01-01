/**
 * Hero & Mercenary Panel Stat Aggregation, 3-Stage D2R Sunder + 1/5 Conviction/LR Pierce,
 * Defense CtH, 4D Tactical Mobility & 25fps Mastery Action Frame Calculators.
 * 100% Zero-DOM Pure TypeScript.
 */
import {
  BASES, RUNES, RUNE_MAP, UNIQUES, SET_ITEMS, SET_FAMILIES, RUNEWORDS,
  HORADRIC_JEWELS, JEWEL_MAP, ATLAS_NODES, DIFFICULTY_TIERS,
  BASE_CLASS_RESTRICTIONS, ITEM_CLASS_RESTRICTION_OVERRIDES, CLAW_BASE_IDS, WARRIOR_DUAL_WIELD_BASE_IDS, HAND_XBOW_BASE_IDS,
  BOW_QUIVER_ONLY_BASE_IDS, QUIVER_BASE_IDS, isItemBowQuiverOnly, isItemQuiverOffhand, isItemTwoHandedNoOffhand, checkWeaponOffhandPairCompat, isOffhandDualWieldEligible,
  MERC_ARCHETYPES, MASTERY_DAMAGE_PROFILES, MASTERY_DEFS, MASTERY_SKILL_KITS,
  MASTERY_DOCTRINES, SECONDARY_DOCTRINES, getKeystoneInfo, getSecondaryDoctrineSpec,
  checkMasteryRouteWeaponEquipAllowed, checkMasteryWeaponRequirement, calcRuneEquipLevelByOrder,
  calcRunewordEquipLevelInfo, matchesRunewordBase
} from '../data';
import { Game } from '../state';
import type { DifficultyId, ItemEntity } from '../types';
import type { ElementV4 } from '../v4/contracts/elements';
import type { WaypointActV42 } from '../v4/hostSession/endgameRealmsDataV42';
import type { SpawnedUiEnemyV42 } from '../v4/hostSession/zoneEcologyTypesV42';
import { SoundFx, StageBridge, showToast, pushLog, renderAll } from '../ports';
import { calcSorcCastFrames, calcSorcFhrFrames, calcMercJabFrames, probeNextBp, calcEffectiveUniqueMf, calcHyperbolicEias, calcBowSpeedScore, calcMartialSpeedScore, SHIELD_BASE_BLOCK_MAP, calcD2ShieldBlockPct } from './animBreakpoints';
import { BuildSynergyCore, calcSecondaryCrossSkillProfile } from './buildSynergyEngine';
import {
  getWaypointByIdV42,
  resolveUnlockedActsForSlotV42,
  WAYPOINT_HUNT_ZONES_V42,
} from '../v4/hostSession/waypointAndRealmCatalogV42';
import {
  classifyEquippedElemPierceAndIncV2,
  extractOskillSourcesFromEquippedMapV2,
  getMasteryPluginV2,
  getPrimaryDoctrineV2,
  resolveAvailableOskillMountsV2,
  selectMountedFifthSlotOskillV2,
} from '../v4/hostSession/shellMasteryProjectionV4';
import { getActiveSlotBranchProfileV4 } from '../v4/hostSession/v4BranchIdentityV4';
import { inspectHostAllocationV4 } from '../v4/hostSession/v41BuildSyncHelperV4';
import { isItemIndestructible } from '../items/itemFactory';
import { Stage6Runtime } from '../items/craftingAndCube';
import { MonsterEcologyRuntime, Stage7Runtime, spawnWaveForCurrentNode, ChronicleRuntime } from '../v4/hostSession/shellRuntimeFacadeV4';
import { getRegisteredV41SessionForHostV4, overlayV41StatsOntoHeroAggregatedV4, overlayV41StatsOntoMercAggregatedV4 } from '../v4/hostSession/v41SingleSourceBridgeV4';
import { effectiveMonsterResistanceV4 } from '../v4/math/defenseMitigation';

export const GAMBIT_PRESET_SPECS: Record<string, {
  id: 'speed' | 'balanced' | 'survival';
  label: string;
  shortBadge: string;
  dmgDealtMult: number;
  dmgTakenMult: number;
  desc: string;
}> = {
  speed: {
    id: 'speed',
    label: '⚡ 速刷清场',
    shortBadge: '速刷 (+10%伤害 / 全程群攻倾泻 / 自动突袭)',
    dmgDealtMult: 1.10,
    dmgTakenMult: 1.06,
    desc: '激进速刷姿态：伤害输出 +10%（承伤 +6%），单怪亦强制倾泻群攻清场技，跳过小怪防御护盾起手，45%蓝线提前喝蓝并在精英战自动触发破阵突袭'
  },
  balanced: {
    id: 'balanced',
    label: '⚖ 均衡推进',
    shortBadge: '均衡 (标准循环 · 群怪AOE / 单体攻坚)',
    dmgDealtMult: 1.0,
    dmgTakenMult: 1.0,
    desc: '均衡推进姿态：维持专精增益/减益起手，精英 >55% 血量施放削血爆发，≥2 怪使用群攻清场、单怪自动切高倍率单点主攻'
  },
  survival: {
    id: 'survival',
    label: '🛡 稳健保命',
    shortBadge: '保命 (-14%承伤 / 护盾无缝续杯 / 高血线喝药&护体)',
    dmgDealtMult: 0.94,
    dmgTakenMult: 0.86,
    desc: '专家稳健姿态：角色承伤 -14%（输出 -6%），护盾/战吼/减伤提前 2.4 秒无缝续杯，开启高危词缀奥术护体，68% 高血线提前饮药并在残血自动滑步护盾'
  }
};

export function getActiveGambitPresetId(slOpt: any = null): 'speed' | 'balanced' | 'survival' {
  const sl = slOpt || ((typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null);
  const raw = sl?.gambitPreset || (Game as any)?.gambitPreset || 'balanced';
  return (raw === 'speed' || raw === 'survival' || raw === 'balanced') ? raw : 'balanced';
}

export function getGambitThresholdMeta(
  g: any,
  mKeyArg?: string,
  docCodeArg?: string,
  presetArg?: 'speed' | 'balanced' | 'survival'
): { editable: boolean; label: string; min: number; max: number; defaultVal: number; effectiveVal: number } {
  const kind = g?.kind || '';
  const mKey = mKeyArg || getActiveMasteryKey();
  const docCode = docCodeArg || getActiveDoctrineCode();
  const preset = presetArg || getActiveGambitPresetId();
  if (kind === 'curse_lr' || kind === 'light_bolt') {
    return { editable: false, label: '', min: 0, max: 0, defaultVal: 0, effectiveVal: 0 };
  }
  if (kind === 'chain_light') {
    const defCl = preset === 'speed' ? 1 : 2;
    const rawCl = Number(g?.threshold);
    const effCl = Number.isFinite(rawCl) && rawCl >= 1 ? Math.max(1, Math.min(8, Math.round(rawCl))) : defCl;
    return { editable: true, label: '敌数≥', min: 1, max: 8, defaultVal: defCl, effectiveVal: effCl };
  }
  if (kind === 'self_mana') {
    const defMp = preset === 'speed' ? 45 : (preset === 'survival' ? 38 : 32);
    const rawMp = Number(g?.threshold);
    const effMp = Number.isFinite(rawMp) && rawMp >= 1 ? Math.max(5, Math.min(95, Math.round(rawMp))) : defMp;
    return { editable: true, label: 'MP≤%', min: 5, max: 95, defaultVal: defMp, effectiveVal: effMp };
  }
  if (kind === 'static_field') {
    if (mKey === 'storm_sorcery') {
      const defVal = preset === 'speed' ? 65 : 75;
      const raw = Number(g?.threshold);
      const eff = Number.isFinite(raw) && raw > 0 ? Math.max(35, Math.min(95, Math.round(raw))) : defVal;
      return { editable: true, label: '敌HP≥%', min: 35, max: 95, defaultVal: defVal, effectiveVal: eff };
    }
    if (mKey === 'horadric_arcanist') {
      const defVal = preset === 'speed' ? 74 : (docCode === 'B' ? 80 : 82);
      const raw = Number(g?.threshold);
      const eff = Number.isFinite(raw) && raw >= 50 ? Math.max(50, Math.min(96, Math.round(raw))) : defVal;
      return { editable: true, label: '炉温≥', min: 50, max: 96, defaultVal: defVal, effectiveVal: eff };
    }
    if (mKey === 'zealot_penitent') {
      const defVal = preset === 'speed' ? 44 : 55;
      const raw = Number(g?.threshold);
      const eff = Number.isFinite(raw) && raw > 0 ? Math.max(28, Math.min(100, Math.round(raw))) : defVal;
      return { editable: true, label: '怒气≥', min: 28, max: 100, defaultVal: defVal, effectiveVal: eff };
    }
    if (mKey === 'holy_crusader') {
      const defVal = preset === 'survival' ? 88 : (preset === 'speed' ? 65 : 76);
      const raw = Number(g?.threshold);
      const eff = Number.isFinite(raw) && raw > 0 ? Math.max(30, Math.min(95, Math.round(raw))) : defVal;
      return { editable: true, label: '群疗HP≤%', min: 30, max: 95, defaultVal: defVal, effectiveVal: eff };
    }
    if (mKey === 'shadow_assassin') {
      const defVal = preset === 'speed' ? 2 : 3;
      const raw = Number(g?.threshold);
      const eff = (Number.isFinite(raw) && raw >= 1 && raw <= 3) ? Math.round(raw) : defVal;
      return { editable: true, label: docCode === 'B' ? '聚气≥球' : '超载≥层', min: 1, max: 3, defaultVal: defVal, effectiveVal: eff };
    }
    // necrotic_artifice / valkyrie_ranger / primal_druid 槽位1基于冷却与领域覆盖触发，无数值阈值输入
    return { editable: false, label: '', min: 0, max: 0, defaultVal: 0, effectiveVal: 0 };
  }
  const defHp = Number(g?.threshold) || 50;
  const rawHp = Number(g?.threshold);
  const effHp = Number.isFinite(rawHp) && rawHp >= 1 ? Math.max(5, Math.min(95, Math.round(rawHp))) : defHp;
  return { editable: true, label: 'HP≤%', min: 5, max: 95, defaultVal: defHp, effectiveVal: effHp };
}

export function buildDefaultGambitsForMastery(pri = 'storm_sorcery', isHardcore = false, presetMode: 'speed' | 'balanced' | 'survival' = 'balanced') {
  const isMelee = pri === 'zealot_penitent' || pri === 'holy_crusader' || pri === 'shadow_assassin';
  const sl = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null;
  const docCode = (sl && sl.primaryMastery === pri) ? getActiveDoctrineCode(sl) : 'A';
  const staticDefTh = getGambitThresholdMeta({ kind: 'static_field' }, pri, docCode, presetMode).defaultVal;
  if (presetMode === 'speed') {
    return [
      { id: 'g_evac', label: '绝境保命回城 (HP低于阈值且大紫与超红耗尽)', enabled: isHardcore, threshold: isHardcore ? 25 : 15, kind: 'evacuate' },
      { id: 'g_rejuv', label: '主角濒危秒喝腰带药水', enabled: true, threshold: isHardcore ? 44 : 32, kind: 'self_heal', lastTick: -99 },
      { id: 'g_mana', label: '先驱法力低于阈值% (激进速刷防断蓝) → 瞬饮腰带超蓝药水', enabled: true, threshold: 45, kind: 'self_mana', lastTick: -99 },
      { id: 'g_tele_leash', label: '随从遇险遭集火读条时 → 【相位牵引(TP救随从)】', enabled: true, threshold: 30, kind: 'merc_leash', lastTick: -99 },
      { id: 'g_merc', label: '契约随从残血自动喂药 (Shift+药水)', enabled: true, threshold: 28, kind: 'merc_heal', lastTick: -99 },
      { id: 'g_lr', label: '迎战精英/首领、高抗免疫或受诅咒时 → 施放【专精破抗/起手技】', enabled: true, threshold: 0, kind: 'curse_lr', lastTick: -99 },
      { id: 'g_static', label: '满足资源/削血条件时 → 激进抢放【专精爆发/终结技】', enabled: true, threshold: staticDefTh, kind: 'static_field' },
      { id: 'g_cl', label: '小怪群攻倾泻 (存活敌人数 ≥ 1，单首领自动让位融王技) → 施放【专精AOE清场技】', enabled: true, threshold: 1, kind: 'chain_light' },
      { id: 'g_bolt', label: '默认常驻循环 / 单体首领聚焦 → 施放【专精主攻单点技】', enabled: true, threshold: 0, kind: 'light_bolt' }
    ];
  }
  if (presetMode === 'survival') {
    return [
      { id: 'g_evac', label: '绝境保命回城 (HP低于阈值且大紫与超红耗尽)', enabled: isHardcore, threshold: isHardcore ? 42 : 30, kind: 'evacuate' },
      { id: 'g_ward', label: '遭遇信念/狂热/诅咒高危怪且HP低于阈值 → 净化诅咒并开启5秒【奥术护体】', enabled: true, threshold: 86, kind: 'anti_affix_ward', lastTick: -99 },
      { id: 'g_rejuv', label: '主角高血线提前饮用腰带药水防暴毙', enabled: true, threshold: 68, kind: 'self_heal', lastTick: -99 },
      { id: 'g_tele_leash', label: '随从遇险遭集火读条时 → 积极【相位牵引(TP救随从)】', enabled: true, threshold: 60, kind: 'merc_leash', lastTick: -99 },
      { id: 'g_merc', label: '契约随从高血线自动喂药护航', enabled: true, threshold: 55, kind: 'merc_heal', lastTick: -99 },
      { id: 'g_mana', label: '先驱法力低于阈值% → 瞬饮腰带超蓝药水', enabled: true, threshold: 38, kind: 'self_mana', lastTick: -99 },
      { id: 'g_lr', label: '无缝续杯护盾/减伤/诅咒 → 优先维持【专精战术起手技】', enabled: true, threshold: 0, kind: 'curse_lr', lastTick: -99 },
      { id: 'g_static', label: '安全窗口施放【专精削血/群疗领域技】', enabled: true, threshold: staticDefTh, kind: 'static_field' },
      { id: 'g_cl', label: '存活敌人数 ≥ 2 时 → 施放【专精AOE清场技】', enabled: true, threshold: 2, kind: 'chain_light' },
      { id: 'g_bolt', label: '默认常驻循环 → 施放【专精主攻单点技】', enabled: true, threshold: 0, kind: 'light_bolt' }
    ];
  }
  const evacTh = isHardcore ? 34 : (isMelee ? 25 : 22);
  const healTh = isHardcore ? 54 : (isMelee ? 48 : 42);
  return [
    { id: 'g_evac', label: '绝境保命回城 (HP低于阈值且大紫与超红耗尽)', enabled: isHardcore, threshold: evacTh, kind: 'evacuate' },
    { id: 'g_rejuv', label: '主角濒危秒喝腰带药水', enabled: true, threshold: healTh, kind: 'self_heal', lastTick: -99 },
    { id: 'g_mana', label: '先驱法力低于阈值% (防燃蓝断档) → 瞬饮腰带超蓝药水', enabled: true, threshold: 32, kind: 'self_mana', lastTick: -99 },
    { id: 'g_tele_leash', label: '随从遇险遭集火读条时 → 优先【相位牵引(TP救随从)】断锁省药水', enabled: true, threshold: 52, kind: 'merc_leash', lastTick: -99 },
    { id: 'g_merc', label: '契约随从残血自动喂药 (Shift+药水)', enabled: true, threshold: 40, kind: 'merc_heal', lastTick: -99 },
    { id: 'g_lr', label: '目标高抗或未挂减益时 → 施放【专精战术起手技】', enabled: true, threshold: 0, kind: 'curse_lr', lastTick: -99 },
    { id: 'g_static', label: '精英血量高于阈值时 → 施放【专精削血/爆发技】', enabled: true, threshold: staticDefTh, kind: 'static_field' },
    { id: 'g_cl', label: '存活敌人数 ≥ 2 时 → 施放【专精AOE清场技】', enabled: true, threshold: 2, kind: 'chain_light' },
    { id: 'g_bolt', label: '默认常驻循环 → 施放【专精主攻单点技】', enabled: true, threshold: 0, kind: 'light_bolt' }
  ];
}

export function applyGambitPresetMode(preset: 'speed' | 'balanced' | 'survival') {
  const mode: 'speed' | 'balanced' | 'survival' = (preset === 'speed' || preset === 'survival') ? preset : 'balanced';
  const sl = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null;
  const pri = sl ? sl.primaryMastery : 'storm_sorcery';
  const isHc = Boolean(sl && sl.realm === 'hardcore');
  const nextChain = buildDefaultGambitsForMastery(pri, isHc, mode);
  (Game as any).gambitPreset = mode;
  Game.gambits = nextChain;
  if (sl) {
    sl.gambitPreset = mode;
    sl._v90GambitMigrated = true;
    sl.gambits = JSON.parse(JSON.stringify(nextChain));
  }
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  return GAMBIT_PRESET_SPECS[mode];
}

export function getGrailBonuses() {
  const uCount = Game.grail.uniques.size;
  const sCount = Game.grail.sets ? Game.grail.sets.size : 0;
  const rwCount = Game.grail.runewords.size;
  const rCount = Game.grail.runes.size;
  const totalPool = UNIQUES.length + SET_ITEMS.length + RUNEWORDS.length + RUNES.length;
  const unlockedAll = uCount + sCount + rwCount + rCount;
  const rawCompletionPct = Math.floor((unlockedAll / Math.max(1, totalPool)) * 100);
  // 严格整数口径：只有全齐才显示 100%，否则向下取整并封顶 99%
  const completionPct =
    totalPool > 0 && unlockedAll >= totalPool ? 100 : Math.max(0, Math.min(99, rawCompletionPct));
  const milestoneTitle = completionPct >= 90 ? '👑 永恒圣杯冠冕宗师 (≥90%)'
    : (completionPct >= 65 ? '✦ 庇护所大贤者 (≥65%)'
    : (completionPct >= 35 ? '❖ 赫拉迪姆学者 (≥35%)' : '荒野寻宝学徒'));
  const rwRollFloorRatio = completionPct >= 90 ? 0.20 : (completionPct >= 65 ? 0.12 : (completionPct >= 35 ? 0.06 : 0));
  const gheedLuckMult = completionPct >= 90 ? 1.60 : (completionPct >= 65 ? 1.35 : (completionPct >= 35 ? 1.18 : 1.0));
  const grailSynergyPct = completionPct >= 90 ? 15 : (completionPct >= 65 ? 8 : 0);
  return {
    totalUnlocked: uCount + rwCount,
    setsUnlocked: sCount,
    completionPct,
    milestoneTitle,
    rwRollFloorRatio,
    gheedLuckMult,
    grailSynergyPct,
    freeId: (uCount + sCount) >= 2,
    bonusFp: (uCount + rwCount) * 2 + sCount,
    bonusMf: uCount * 8 + rwCount * 10 + sCount * 5,
    offlineCapHours: 72
  };
}


type ProgressSlot = {
  seasonId?: string; startMode?: string; level?: number;
  difficulty?: DifficultyId; unlockedDifficulties?: DifficultyId[]; clearedDifficulties?: DifficultyId[];
  unlockedActsByDiff?: Record<DifficultyId, WaypointActV42[]>;
  battleTrackMode?: string; activeWaypointId?: string; autoFollowTzWaypoint?: boolean; expeditionStreak?: number;
  questRewards?: {
    completed: string[]; akaraAllStats: number; bonusSkillPts: number;
    bonusBaseLife: number; anyaAllRes: number; larzukVouchers: number;
  };
};

export function ensureSlotWaypointFields(sl: ProgressSlot | null) {
  if (!sl) return { unlockedActs: [], mode: 'expedition', wp: WAYPOINT_HUNT_ZONES_V42[0] };
  ensureSlotDifficultyFields(sl);
  if (!sl.unlockedActsByDiff || typeof sl.unlockedActsByDiff !== 'object') {
    sl.unlockedActsByDiff = { normal: [], nightmare: [], hell: [] };
  }
  for (const d of ['normal', 'nightmare', 'hell'] as const) {
    sl.unlockedActsByDiff[d] = [...resolveUnlockedActsForSlotV42(sl, d)];
  }
  sl.battleTrackMode = sl.battleTrackMode === 'waypoint' ? 'waypoint' : 'expedition';
  sl.activeWaypointId = sl.activeWaypointId || 'wp_a1_countess';
  sl.autoFollowTzWaypoint = Boolean(sl.autoFollowTzWaypoint);
  sl.expeditionStreak = Math.max(0, Math.min(15, Number(sl.expeditionStreak) || 0));

  const curActs = sl.unlockedActsByDiff[sl.difficulty ?? 'hell'] || [];
  if (sl.battleTrackMode === 'waypoint' && curActs.length === 0) {
    sl.battleTrackMode = 'expedition';
  }
  let wpObj = getWaypointByIdV42(sl.activeWaypointId);
  if (!wpObj || (curActs.length > 0 && !curActs.includes(wpObj.act))) {
    wpObj = WAYPOINT_HUNT_ZONES_V42.find(w => curActs.includes(w.act)) || WAYPOINT_HUNT_ZONES_V42[0];
    sl.activeWaypointId = wpObj.waypointId;
  }
  return { unlockedActs: curActs, mode: sl.battleTrackMode, wp: wpObj };
}

export function ensureSlotDifficultyFields(sl: ProgressSlot | null) {
  if (!sl) return DIFFICULTY_TIERS.hell;
  const isLowPioneer = ((sl.seasonId || 'standard').startsWith('pioneer') || sl.startMode === 'lv1_pioneer') && (sl.level || 1) < 70;
  if (!sl.difficulty) {
    sl.difficulty = isLowPioneer ? ((sl.level || 1) >= 36 ? 'nightmare' : 'normal') : 'hell';
  }
  if (!Array.isArray(sl.unlockedDifficulties) || sl.unlockedDifficulties.length === 0) {
    sl.unlockedDifficulties = sl.difficulty === 'hell'
      ? ['normal', 'nightmare', 'hell']
      : (sl.difficulty === 'nightmare' ? ['normal', 'nightmare'] : ['normal']);
  }
  if (!Array.isArray(sl.clearedDifficulties)) {
    sl.clearedDifficulties = sl.difficulty === 'hell' ? ['normal', 'nightmare'] : [];
  }
  if (sl.difficulty !== 'hell' && (sl as any).hellTormentTier) {
    (sl as any).hellTormentTier = 0;
  }
  return DIFFICULTY_TIERS[sl.difficulty] || DIFFICULTY_TIERS.hell;
}

export function getActiveDifficultySpec() {
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    return ensureSlotDifficultyFields(ChronicleRuntime.getActiveSlot());
  }
  return DIFFICULTY_TIERS.hell;
}

export function ensureSlotQuestRewards(sl: ProgressSlot | null) {
  if (!sl) return { completed: [], akaraAllStats: 0, bonusSkillPts: 0, bonusBaseLife: 0, anyaAllRes: 0, larzukVouchers: 0 };
  if (!sl.questRewards) {
    const isEndgameSandbox = !((sl.seasonId || 'standard').startsWith('pioneer') || sl.startMode === 'lv1_pioneer') && (sl.level || 85) >= 75;
    sl.questRewards = isEndgameSandbox
      ? {
          completed: [
            'normal:d3', 'normal:d5', 'normal:d10', 'normal:d12', 'normal:d15',
            'nightmare:d3', 'nightmare:d5', 'nightmare:d10', 'nightmare:d12', 'nightmare:d15'
          ],
          akaraAllStats: 10,
          bonusSkillPts: 4,
          bonusBaseLife: 40,
          anyaAllRes: 20,
          larzukVouchers: 1
        }
      : {
          completed: [],
          akaraAllStats: 0,
          bonusSkillPts: 0,
          bonusBaseLife: 0,
          anyaAllRes: 0,
          larzukVouchers: 0
        };
  }
  const qr = sl.questRewards;
  if (!Array.isArray(qr.completed)) qr.completed = [];
  if (typeof qr.akaraAllStats !== 'number' || !Number.isFinite(qr.akaraAllStats)) qr.akaraAllStats = 0;
  if (typeof qr.bonusSkillPts !== 'number' || !Number.isFinite(qr.bonusSkillPts)) qr.bonusSkillPts = 0;
  if (typeof qr.bonusBaseLife !== 'number' || !Number.isFinite(qr.bonusBaseLife)) qr.bonusBaseLife = 0;
  if (typeof qr.anyaAllRes !== 'number' || !Number.isFinite(qr.anyaAllRes)) qr.anyaAllRes = 0;
  if (typeof qr.larzukVouchers !== 'number' || !Number.isFinite(qr.larzukVouchers)) qr.larzukVouchers = 0;
  return qr;
}

export function getItemEquipRequirements(item: ItemEntity) {
  if (!item) return { reqLvl: 1, reqStr: 0, reqDex: 0 };
  const maxSocRuneOrder = Array.isArray(item.socketedRunes) && item.socketedRunes.length > 0
    ? Math.max(...item.socketedRunes.map(rid => RUNE_MAP[rid]?.order || 1))
    : 0;
  if ((item.ilvl || 1) <= 5 && maxSocRuneOrder <= 13) return { reqLvl: 1, reqStr: 0, reqDex: 0 };
  if (typeof item.reqLvlOverride === 'number' && maxSocRuneOrder <= 13) return { reqLvl: item.reqLvlOverride, reqStr: 0, reqDex: 0 };
  const base = BASES[item.baseId] || { qlvl: 10, slot: 'armor', subType: 'body_armor' };
  const hasHel = Array.isArray(item.socketedRunes) && item.socketedRunes.includes('rune_15_hel');
  const reqMult = hasHel ? 0.8 : 1.0;
  const ethDiscount = item.ethereal ? 10 : 0;

  // 1. 镶嵌符文等级门槛（与圣典及浮窗 100% 同源：calcRuneEquipLevelByOrder）
  let runeReqLvl = 1;
  if (Array.isArray(item.socketedRunes) && item.socketedRunes.length > 0) {
    for (const rid of item.socketedRunes) {
      const rObj = RUNE_MAP[rid];
      if (rObj) {
        const rl = calcRuneEquipLevelByOrder(rObj.order);
        if (rl > runeReqLvl) runeReqLvl = rl;
      }
    }
  }

  // 2. 品质与底材等级门槛
  let gearReqLvl = 1;
  if (item.quality === 'unique' && item.uniqueId) {
    const uDef = UNIQUES.find(u => u.id === item.uniqueId);
    gearReqLvl = Math.min(76, Math.max(8, Math.round(((uDef?.qlvl) || base.qlvl || 30) * 0.80)));
  } else if (item.quality === 'set' && item.setItemId) {
    const sDef = SET_ITEMS.find(s => s.id === item.setItemId);
    gearReqLvl = Math.min(71, Math.max(18, Math.round(((sDef?.qlvl) || base.qlvl || 35) * 0.78)));
  } else if (item.quality === 'crafted') {
    const hasPlus2 = (item.modifiers || []).some(m => m.stat === 'all_skills' && m.value >= 2);
    gearReqLvl = hasPlus2 ? (base.slot === 'amulet' ? 89 : 76) : Math.min(72, Math.max(12, Math.round((item.ilvl || 50) * 0.68)));
  } else {
    const effQ = Math.min(item.ilvl || 12, base.qlvl || 12);
    gearReqLvl = effQ <= 20 ? Math.max(1, Math.floor(effQ * 0.45)) : Math.min(66, Math.round(effQ * 0.64));
  }
  const reqLvl = Math.max(1, runeReqLvl, gearReqLvl);

  // 3. 力量与敏捷属性门槛（既阻止 Lv.1 白板小号越级穿神装，又契合角色加点体系）
  let rawStr = 0;
  let rawDex = 0;
  const bq = Math.min(item.ilvl || 85, base.qlvl || 20);
  if (base.id === 'monarch' || base.id === 'zakarum_shield') {
    rawStr = base.id === 'monarch' ? 92 : 86;
  } else if (base.subType === 'shield') {
    rawStr = bq >= 40 ? 46 : 20;
  } else if (base.subType === 'body_armor' || base.subType === 'merc_armor') {
    rawStr = bq >= 80 ? 84 : (bq >= 50 ? 52 : 24);
  } else if (base.subType === 'helm' || base.subType === 'merc_helm') {
    rawStr = bq >= 75 ? 58 : 25;
  } else if (base.subType === 'bow') {
    rawStr = bq >= 75 ? 54 : 25;
    rawDex = bq >= 75 ? 78 : 32;
  } else if (base.subType === 'polearm' || base.subType === 'spear') {
    rawStr = bq >= 75 ? 95 : 42;
    rawDex = bq >= 75 ? 55 : 25;
  } else if (base.subType === 'sword' || base.subType === 'mace') {
    rawStr = bq >= 70 ? 45 : 22;
    rawDex = base.id === 'phase_blade' ? 68 : 0;
  }
  const reqStr = rawStr > 0 ? Math.max(0, Math.round((rawStr - ethDiscount) * reqMult)) : 0;
  const reqDex = rawDex > 0 ? Math.max(0, Math.round((rawDex - ethDiscount) * reqMult)) : 0;
  return { reqLvl, reqStr, reqDex };
}

export function resolveRunewordEquipStatus(rwOrId: any, clvlRaw = 85, ownedItemsArg?: any[]): {
  genericReqLvl: number;
  effectiveReqLvl: number;
  hasConcreteItem: boolean;
  concreteKind: 'crafted' | 'base' | 'none';
  bestConcreteItem: any | null;
  bestEmptyReadyBase: any | null;
  bestEmptyReadyReqLvl: number;
  starterExemptApplied: boolean;
  starterBaseLv1Eligible: boolean;
  usableNow: boolean;
} {
  const rw = typeof rwOrId === 'string' ? RUNEWORDS.find((r: any) => r.id === rwOrId) : rwOrId;
  const clvl = Math.max(1, Math.floor(Number(clvlRaw) || 1));
  const lvlInfo = calcRunewordEquipLevelInfo(rw);
  const seq: string[] = Array.isArray(rw?.seq) ? rw.seq : [];
  const ownedItems = Array.isArray(ownedItemsArg)
    ? ownedItemsArg
    : [
        ...(Array.isArray(Game.bag) ? Game.bag : []),
        ...(Array.isArray(Game.stash) ? Game.stash : []),
        ...Object.values(Game.equipped || {}).filter(Boolean),
      ];

  let bestConcrete: { item: any; reqLvl: number; kind: 'crafted' | 'base' } | null = null;
  let bestEmptyBase: { item: any; reqLvl: number } | null = null;

  for (const it of ownedItems) {
    if (!it) continue;
    if (rw && it.activeRunewordId === rw.id) {
      const actualLvl = getItemEquipRequirements(it).reqLvl;
      if (!bestConcrete || actualLvl < bestConcrete.reqLvl || (actualLvl === bestConcrete.reqLvl && bestConcrete.kind !== 'crafted')) {
        bestConcrete = { item: it, reqLvl: actualLvl, kind: 'crafted' };
      }
      continue;
    }
    if (!rw || it.activeRunewordId || it.corrupted) continue;
    if (it.quality !== 'normal' && it.quality !== 'superior') continue;
    if (it.sockets !== seq.length || seq.length === 0) continue;
    if (!matchesRunewordBase(rw, BASES[it.baseId])) continue;
    const jCnt = Array.isArray(it.socketedJewels) ? it.socketedJewels.length : 0;
    if (jCnt > 0) continue;
    const sr: string[] = Array.isArray(it.socketedRunes) ? it.socketedRunes : [];
    if (sr.length >= seq.length) continue;
    if (!sr.every((rid, idx) => rid === seq[idx])) continue;

    const projectedLvl = getItemEquipRequirements({ ...it, socketedRunes: [...seq] }).reqLvl;
    if (!bestConcrete || projectedLvl < bestConcrete.reqLvl) {
      bestConcrete = { item: it, reqLvl: projectedLvl, kind: 'base' };
    }
    if (sr.length === 0) {
      if (!bestEmptyBase || projectedLvl < bestEmptyBase.reqLvl) {
        bestEmptyBase = { item: it, reqLvl: projectedLvl };
      }
    }
  }

  if (bestConcrete) {
    return {
      genericReqLvl: lvlInfo.reqLvl,
      effectiveReqLvl: bestConcrete.reqLvl,
      hasConcreteItem: true,
      concreteKind: bestConcrete.kind,
      bestConcreteItem: bestConcrete.item,
      bestEmptyReadyBase: bestEmptyBase ? bestEmptyBase.item : null,
      bestEmptyReadyReqLvl: bestEmptyBase ? bestEmptyBase.reqLvl : bestConcrete.reqLvl,
      starterExemptApplied: bestConcrete.reqLvl < lvlInfo.reqLvl,
      starterBaseLv1Eligible: lvlInfo.starterBaseLv1Eligible,
      usableNow: clvl >= bestConcrete.reqLvl,
    };
  }

  return {
    genericReqLvl: lvlInfo.reqLvl,
    effectiveReqLvl: lvlInfo.reqLvl,
    hasConcreteItem: false,
    concreteKind: 'none',
    bestConcreteItem: null,
    bestEmptyReadyBase: null,
    bestEmptyReadyReqLvl: lvlInfo.reqLvl,
    starterExemptApplied: false,
    starterBaseLv1Eligible: lvlInfo.starterBaseLv1Eligible,
    usableNow: clvl >= lvlInfo.reqLvl,
  };
}


// v60：经典硬核法则职业专属底材穿戴限制映射表（覆盖狼头/兽神杖、死灵干瘪颅骨/魂炉、刺客腕爪、圣骑全抗圣盾、游侠大院长弓/雷标/箭袋、法师法球/星盘、苦修链刃）

export function getItemAllowedClasses(item: ItemEntity) {
  if (!item) return null;
  if (item.uniqueId && Object.prototype.hasOwnProperty.call(ITEM_CLASS_RESTRICTION_OVERRIDES, item.uniqueId)) {
    return ITEM_CLASS_RESTRICTION_OVERRIDES[item.uniqueId];
  }
  if (item.setItemId && Object.prototype.hasOwnProperty.call(ITEM_CLASS_RESTRICTION_OVERRIDES, item.setItemId)) {
    return ITEM_CLASS_RESTRICTION_OVERRIDES[item.setItemId];
  }
  const baseClasses = BASE_CLASS_RESTRICTIONS[item.baseId];
  return Array.isArray(baseClasses) && baseClasses.length > 0 ? baseClasses : null;
}

export function formatAllowedClassesLabel(allowedClasses: readonly string[] | null, shortMode = false) {
  if (!Array.isArray(allowedClasses) || allowedClasses.length === 0) return '';
  return allowedClasses.map(mk => {
    const d = (typeof MASTERY_DEFS !== 'undefined' && MASTERY_DEFS[mk]) ? MASTERY_DEFS[mk] : null;
    return d ? (shortMode ? d.short : d.name) : mk;
  }).join(' / ');
}

export function checkCanEquipToTarget(item: ItemEntity, targetSlot: string) {
  const req = getItemEquipRequirements(item);
  const sl = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null;
  const heroLvl = sl ? (sl.level || 85) : 85;
  const activePri = sl ? (sl.primaryMastery || 'storm_sorcery') : 'storm_sorcery';
  const activePriName = (typeof MASTERY_DEFS !== 'undefined' && MASTERY_DEFS[activePri]) ? MASTERY_DEFS[activePri].name : activePri;
  const allowedClasses = getItemAllowedClasses(item);
  const reqClassLabel = formatAllowedClassesLabel(allowedClasses, false);
  const isMercTarget = (targetSlot || '').startsWith('merc_');

  if (isMercTarget) {
    const mercSpec = getActiveMercSpec();
    const mercStr = Math.round(35 + heroLvl * 2.1);
    const mercDex = Math.round(32 + heroLvl * 1.8);
    const okLvl = heroLvl >= req.reqLvl;
    const okStr = mercStr >= req.reqStr;
    const okDex = mercDex >= req.reqDex;
    // 承袭经典重置版随从职业专武规则：A1修女游侠可使用大院长之弓，其余职业专属狼头/刺客爪/链刃/法球等随从不可穿戴
    const mercAllowsClassItem = !allowedClasses || (mercSpec.id === 'act1_rogue' && item && item.baseId === 'grand_matron_bow' && targetSlot === 'merc_weapon');
    const okClass = Boolean(mercAllowsClassItem);
    const reason = !okClass
      ? `职业限制：该装备仅限【${reqClassLabel}】穿戴，随从【${mercSpec.shortTab}】无法装备`
      : `随从穿戴未达标：需 Lv.${req.reqLvl}${req.reqStr ? ` · 力${req.reqStr}` : ''}${req.reqDex ? ` · 敏${req.reqDex}` : ''}`;
    return {
      ok: okLvl && okStr && okDex && okClass,
      okClass,
      allowedClasses,
      reqClassLabel,
      reason,
      req,
      actorLabel: mercSpec.shortTab,
      curLvl: heroLvl,
      curStr: mercStr,
      curDex: mercDex
    };
  }

  const heroSt = getHeroAggregatedStats();
  const curStr = heroSt.total_strength || 25;
  const curDex = heroSt.total_dexterity || 25;
  const okLvl = heroLvl >= req.reqLvl;
  const okStr = curStr >= req.reqStr;
  const okDex = curDex >= req.reqDex;
  const okClass = !allowedClasses || allowedClasses.includes(activePri);
  const itemBaseObj = item ? BASES[item.baseId] : null;
  const isPuttingWeaponInOffhand = (targetSlot === 'shield' || targetSlot === 'alt_shield') && itemBaseObj && itemBaseObj.slot === 'weapon';
  const okOffhandDualWield = !isPuttingWeaponInOffhand || isOffhandDualWieldEligible(item.baseId, activePri);
  const finalOkClass = okClass && okOffhandDualWield;
  let okHandCompat = true;
  let handCompatReason = '';
  if (targetSlot === 'weapon') {
    const activeDocNow = getActiveDoctrineCode(sl);
    const routeWepChk = checkMasteryRouteWeaponEquipAllowed(activePri, activeDocNow, item);
    if (!routeWepChk.ok) {
      okHandCompat = false;
      handCompatReason = routeWepChk.reason;
    }
  } else if (targetSlot === 'shield' || targetSlot === 'alt_shield') {
    const pairedMainSlot = targetSlot === 'alt_shield' ? 'alt_weapon' : 'weapon';
    const pairedMain = Game.equipped ? Game.equipped[pairedMainSlot] : null;
    const pairChk = checkWeaponOffhandPairCompat(pairedMain, item, activePri);
    okHandCompat = pairChk.ok;
    handCompatReason = pairChk.reason;
  }
  const dualWieldHintLabel = item && CLAW_BASE_IDS.includes(item.baseId)
    ? '夜帷刺客(双爪)'
    : (item && WARRIOR_DUAL_WIELD_BASE_IDS.includes(item.baseId)
      ? '荆棘苦修者(双持武器)'
      : (item && HAND_XBOW_BASE_IDS.includes(item.baseId) ? '朔风游侠(双持手弩)' : (reqClassLabel || '专属双持职业')));
  const reason = !finalOkClass
    ? (isPuttingWeaponInOffhand && !okOffhandDualWield
      ? `副手双持限制：【${item?.displayName || itemBaseObj?.name || '该武器'}】仅限【${dualWieldHintLabel}】装入副手双持槽（当前主修：${activePriName}）`
      : `职业限制：【${item?.displayName || itemBaseObj?.name || '该装备'}】仅限【${reqClassLabel || '专属职业'}】穿戴（当前主修：${activePriName}）`)
    : (!okHandCompat
      ? handCompatReason
      : `主角未达穿戴门槛：需 Lv.${req.reqLvl}${req.reqStr ? ` · 力${req.reqStr}` : ''}${req.reqDex ? ` · 敏${req.reqDex}` : ''}（当前 Lv.${heroLvl} · 力${curStr} · 敏${curDex}）`);
  return {
    ok: okLvl && okStr && okDex && finalOkClass && okHandCompat,
    okClass: finalOkClass,
    okHandCompat,
    allowedClasses,
    reqClassLabel,
    activePriName,
    reason,
    req,
    actorLabel: '主角',
    curLvl: heroLvl,
    curStr,
    curDex
  };
}

export function swapHeroWeaponSet() {
  const tmpW = Game.equipped.weapon;
  const tmpS = Game.equipped.shield;
  Game.equipped.weapon = Game.equipped.alt_weapon || null;
  Game.equipped.shield = Game.equipped.alt_shield || null;
  Game.equipped.alt_weapon = tmpW || null;
  Game.equipped.alt_shield = tmpS || null;
  Game.activeWeaponSet = Game.activeWeaponSet === 1 ? 2 : 1;

  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    const sl = ChronicleRuntime.getActiveSlot();
    if (sl) sl.activeWeaponSet = Game.activeWeaponSet;
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  const heroSt = getHeroAggregatedStats();
  if (Game.combat && Game.combat.hero) {
    Game.combat.hero.maxHp = heroSt.maxHp;
    Game.combat.hero.maxMana = heroSt.maxMana;
    Game.combat.hero.hp = Math.min(Game.combat.hero.maxHp, Game.combat.hero.hp);
    Game.combat.hero.mana = Math.min(Game.combat.hero.maxMana, Game.combat.hero.mana);
  }
  SoundFx.socketClink();
  const curWName = Game.equipped.weapon ? Game.equipped.weapon.displayName : '空手';
  const boTag = heroSt.battle_orders_pct > 0 ? ` · 战争召唤BO快照生效中 (+${heroSt.battle_orders_pct}%血蓝)` : '';
  pushLog(`武器栏切枪 [X]：已切至【第 ${Game.activeWeaponSet === 1 ? 'I 主战' : 'II 副手'}套装】(${curWName})${boTag}！`, 'text-amber-200 font-semibold');
  showToast(`已切换至第 ${Game.activeWeaponSet === 1 ? 'I' : 'II'} 套主副手 (${curWName})${boTag}`, 'gold');
  renderAll();
}

// 实时同步并夹取当前生命/法力至最新聚合上限（消除暂停态卸下 CTA / 高血装后 HP > maxHp 悬空越界）
export function syncLiveVitalsToAggregatedCaps() {
  if (!Game || !Game.combat || !Game.combat.hero) return;
  const st = getHeroAggregatedStats();
  Game.combat.hero.maxHp = st.maxHp;
  Game.combat.hero.maxMana = st.maxMana;
  if (Game.combat.hero.hp > st.maxHp) Game.combat.hero.hp = st.maxHp;
  if (Game.combat.hero.mana > st.maxMana) Game.combat.hero.mana = st.maxMana;
  if (Game.combat.merc) {
    const mSt = getMercAggregatedStats();
    Game.combat.merc.maxHp = mSt.maxHp || 2700;
    if (Game.combat.merc.hp > Game.combat.merc.maxHp) Game.combat.merc.hp = Game.combat.merc.maxHp;
  }
}

// 裂隙内换装防“隔空飞箱”安全回退：仅在营地/古路点/已净空魔神殿才允许旧装备入公共箱，危险裂隙内一律退回随身行囊！
export function returnReplacedGearToSafeContainer(prevItem: ItemEntity | null) {
  if (!prevItem) return;
  const canStash = typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized || ChronicleRuntime.canAccessSharedStashHere();
  if (canStash) {
    Game.stash.unshift(prevItem);
  } else {
    prevItem._inLockbox = false;
    Game.bag.unshift(prevItem);
    if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.rebalanceDualSatchel();
  }
}


function resolveOskillItemSourceKey(it: any, slotKey: string): string {
  return String(it?.uid || it?.uniqueId || it?.activeRunewordId || slotKey);
}

export function findEquippedTeleportChargeItem() {
  for (const slName of ['weapon', 'shield', 'alt_weapon', 'alt_shield']) {
    const it = Game.equipped?.[slName];
    if (!it || !it.identified) continue;
    const cMod = (it.modifiers || []).find(
      m => (m.stat === 'teleport_charges' || m.stat === 'teleport_charges_max') && m.value > 0
    );
    if (cMod) {
      if (typeof it.curTeleCharges !== 'number') it.curTeleCharges = cMod.value;
      return { item: it, slot: slName, maxCharges: cMod.value };
    }
  }
  return null;
}

export function rechargeTeleportItemsAtCamp() {
  for (const slName of ['weapon', 'shield', 'alt_weapon', 'alt_shield']) {
    const it = Game.equipped?.[slName];
    if (!it || !it.identified) continue;
    const cMod = (it.modifiers || []).find(
      m => (m.stat === 'teleport_charges' || m.stat === 'teleport_charges_max') && m.value > 0
    );
    if (!cMod) continue;
    const maxCharges = cMod.value;
    if (typeof it.curTeleCharges !== 'number') it.curTeleCharges = maxCharges;
    if (it.curTeleCharges < maxCharges) {
      const missing = maxCharges - it.curTeleCharges;
      const cost = Math.min(Game.drawer.materials.gold || 0, missing * 160);
      Game.drawer.materials.gold = Math.max(0, (Game.drawer.materials.gold || 0) - cost);
      it.curTeleCharges = maxCharges;
      pushLog(`✦ 营地秘法充能：已自动补满【${it.displayName}】传送聚气 (${maxCharges}/${maxCharges})${cost > 0 ? `，花费 ${cost.toLocaleString()} 金币` : ''}。`, 'text-violet-300');
    }
    const srcKey = resolveOskillItemSourceKey(it, slName);
    if (Game.combat?.oskillStateV2?.charges) {
      Game.combat.oskillStateV2.charges[srcKey] = maxCharges;
    }
  }
  if (Game.combat) {
    Game.combat.oskillBlinkDangerLockUntil = 0;
    if (Game.combat.oskillStateV2) {
      Game.combat.oskillStateV2.mercRecalled = false;
      Game.combat.oskillStateV2.heroUnderDanger = false;
    }
  }
}

type SkillStats = {
  all_skills?: number; charm_skills?: number; sorceress_skills?: number; v41_class_skill_bonus?: number;
  v41_slot_soft?: { T?: number; P?: number };
};

export function getMobilityProfile(heroStats: { teleport_oskill?: number; faster_cast_rate?: number; faster_run_walk?: number; shadow_ambush?: number } | null) {
  const st = heroStats || getHeroAggregatedStats();
  const sl = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null;
  const pri = sl ? sl.primaryMastery : 'storm_sorcery';
  const innateTele = pri === 'storm_sorcery' || pri === 'horadric_arcanist';
  const enigmaTele = (st.teleport_oskill || 0) > 0;
  const hasPermanentTeleport = enigmaTele || innateTele;
  const chargeObj = findEquippedTeleportChargeItem();
  const chargesLeft = chargeObj ? (chargeObj.item.curTeleCharges || 0) : 0;
  const hasTeleport = hasPermanentTeleport || chargesLeft > 0;

  // 计算第 II 套副手武器栏若切出时的等效飞图 FCR（承袭经典副手双精神/巫师刺凑高FCR飞图、主手切悔恨/风之力输出！）
  const sumFcrOn = (it: ItemEntity | null) => (!it || !it.identified) ? 0 : (it.modifiers || []).filter(m => m.stat === 'faster_cast_rate').reduce((s, m) => s + m.value, 0);
  const mainSetWepFcr = sumFcrOn(Game.equipped.weapon) + sumFcrOn(Game.equipped.shield);
  const altSetWepFcr = sumFcrOn(Game.equipped.alt_weapon) + sumFcrOn(Game.equipped.alt_shield);
  const swapTotalFcr = Math.max(0, (st.faster_cast_rate || 0) - mainSetWepFcr + altSetWepFcr);
  const bestFlyFcr = Math.max(st.faster_cast_rate || 0, swapTotalFcr);
  const usedOffhandFcr = swapTotalFcr > (st.faster_cast_rate || 0);

  const activeKit = (typeof getActiveMasteryKit === 'function')
    ? getActiveMasteryKit()
    : ((typeof MASTERY_SKILL_KITS !== 'undefined' && MASTERY_SKILL_KITS[pri]) ? MASTERY_SKILL_KITS[pri] : { isMartial: false, isRangedBow: false, doctrine: 'A' });
  const docCode = activeKit.doctrine || (typeof getActiveDoctrineCode === 'function' ? getActiveDoctrineCode() : 'A');
  const isMeleeBuild = (pri === 'zealot_penitent')
    || (pri === 'holy_crusader' && docCode === 'B')
    || (pri === 'shadow_assassin' && docCode === 'B')
    || (pri === 'primal_druid' && docCode === 'B');
  const isRangedKiter = !isMeleeBuild;

  // 天生流派步法修正：机关刺客自带速度爆发+15%风筝高跑，狼熊德自带野性狂暴+20%扑杀高跑，近战先锋与远程游侠自带+15%战术机动
  const innateFrw = (pri === 'primal_druid' && docCode === 'B') ? 20
    : ((pri === 'shadow_assassin' && docCode === 'A') ? 15
    : (isMeleeBuild ? 15
    : ((pri === 'valkyrie_ranger' || pri === 'holy_crusader' || pri === 'necrotic_artifice' || pri === 'primal_druid') ? 15 : 0)));
  const rawGearFrw = st.faster_run_walk || 0;
  const frw = rawGearFrw + innateFrw;

  // 赛道 C（暗影切后排）严格限定为：武学影刃刺客（路线B），或穿戴背信/暗影突袭词缀的近战流派（绝不污染远程机关陷阱刺客路线A！）
  const hasAmbushGear = Boolean((st.shadow_ambush || 0) > 0 || (Game.equipped.armor && Game.equipped.armor.activeRunewordId === 'rw_treachery') || (Game.equipped.weapon && Game.equipped.weapon.uniqueId === 'uniq_bartuc'));
  const hasShadowAmbush = Boolean(!hasTeleport && ((pri === 'shadow_assassin' && docCode === 'B') || (isMeleeBuild && hasAmbushGear)));
  const hasMeleeCleave = Boolean(!hasTeleport && isMeleeBuild && !hasShadowAmbush);

  let transitFrames = 16; // 默认徒步跨波寻敌 16 帧 (0.64s)
  if (hasTeleport) {
    transitFrames = calcSorcCastFrames(bestFlyFcr, false); // 7~13 帧离散档位极速飞图！
  } else if (frw > 0 || hasShadowAmbush) {
    transitFrames = Math.max(8, 16 - Math.floor(frw / 10) - (hasShadowAmbush ? 3 : 0));
  }

  let badgeHtml = '';
  if (enigmaTele) {
    badgeHtml = `<span class="ml-1 text-[10px] px-1 rounded bg-purple-950 text-purple-200 border border-purple-400/80 font-semibold" title="空间折跃赛道：过波飞图${transitFrames}帧${usedOffhandFcr ? `(借副手${swapTotalFcr}%FCR)` : ''} · 可越层跳点/斩首跳怪/TP救随从/骑脸叠罗汉">✦谜团折跃(${transitFrames}f${usedOffhandFcr ? '·副FCR' : ''})</span>`;
  } else if (innateTele) {
    badgeHtml = `<span class="ml-1 text-[10px] px-1 rounded bg-indigo-950 text-indigo-200 border border-indigo-400/70" title="法系天生心灵传送：过波飞图${transitFrames}帧${usedOffhandFcr ? `(借副手${swapTotalFcr}%FCR)` : ''} · 可越层/斩首/TP救随从">✦法系传送(${transitFrames}f${usedOffhandFcr ? '·副FCR' : ''})</span>`;
  } else if (chargesLeft > 0) {
    badgeHtml = `<span class="ml-1 text-[10px] px-1 rounded bg-violet-950 text-violet-200 border border-violet-400/70" title="副手聚气传送杖生效：剩余${chargesLeft}发聚气（回营地自动充能）">✦聚气TP[${chargesLeft}发·${transitFrames}f]</span>`;
  } else if (hasShadowAmbush) {
    badgeHtml = `<span class="ml-1 text-[10px] px-1 rounded bg-teal-950 text-teal-200 border border-teal-500/70" title="武学暗影突袭赛道：越过前排侍从直斩金怪首领 · 每波首击2.15倍破甲背刺">🗡暗影切后排(${transitFrames}f)</span>`;
  } else if (isRangedKiter && frw >= 15) {
    const kiteLabel = (pri === 'shadow_assassin') ? '⚙机关疾风风筝'
      : (pri === 'holy_crusader') ? '🛡圣阵行军风筝'
      : (pri === 'valkyrie_ranger' && docCode === 'B') ? '⚡雷标游猎风筝'
      : (pri === 'valkyrie_ranger') ? '🏹高跑穿刺风筝'
      : (pri === 'primal_druid') ? '🌪风暴高跑风筝'
      : '☠骨灵游走风筝';
    badgeHtml = `<span class="ml-1 text-[10px] px-1 rounded bg-sky-950/90 text-sky-200 border border-sky-500/70" title="远程阵地风筝赛道(等效+${frw}%FRW)：保持后排安全射程，开波拉开身位令近战怪附加追击空帧">${kiteLabel}(${transitFrames}f)</span>`;
  } else if (hasMeleeCleave && frw >= 15) {
    const cleaveLabel = (pri === 'primal_druid') ? '🐾狂兽破阵扑杀'
      : (pri === 'holy_crusader') ? '🛡圣剑破阵冲锋'
      : '⚔狂战破阵顺劈';
    badgeHtml = `<span class="ml-1 text-[10px] px-1 rounded bg-emerald-950 text-emerald-200 border border-emerald-500/70" title="近战先锋破阵赛道(等效+${frw}%FRW)：贴身肉搏击杀溢出伤害直接顺劈其余敌人，清波余威轰入下波首怪">${cleaveLabel}(${transitFrames}f)</span>`;
  }

  return {
    hasTeleport,
    hasPermanentTeleport,
    enigmaTele,
    innateTele,
    chargeObj,
    chargesLeft,
    bestFlyFcr,
    usedOffhandFcr,
    swapTotalFcr,
    frw,
    rawGearFrw,
    isMeleeBuild,
    isRangedKiter,
    hasShadowAmbush,
    hasMeleeCleave,
    transitFrames,
    badgeHtml
  };
}

export function consumeTeleportChargeIfNeeded(prof: ReturnType<typeof getMobilityProfile> | null) {
  if (!prof || prof.hasPermanentTeleport) return true;
  if (prof.chargeObj && prof.chargeObj.item.curTeleCharges > 0) {
    prof.chargeObj.item.curTeleCharges -= 1;
    const srcKey = resolveOskillItemSourceKey(prof.chargeObj.item, prof.chargeObj.slot);
    if (Game.combat?.oskillStateV2?.charges) {
      Game.combat.oskillStateV2.charges[srcKey] = prof.chargeObj.item.curTeleCharges;
    }
    return true;
  }
  return false;
}


export function getActiveMercSpec() {
  return MERC_ARCHETYPES[Game.mercType] || MERC_ARCHETYPES.act2_desert;
}

export function ensureValidMercStance() {
  const spec = getActiveMercSpec();
  if (!spec.stances.some((s: readonly string[]) => s[0] === Game.mercAura)) {
    Game.mercAura = spec.stances[0][0];
  }
  return Game.mercAura;
}

export function isItemCompatibleWithActiveMercWeapon(item: ItemEntity) {
  if (!item) return false;
  const base = BASES[item.baseId];
  if (!base) return false;
  const spec = getActiveMercSpec();
  const allowedClasses = getItemAllowedClasses(item);
  if (allowedClasses && !(spec.id === 'act1_rogue' && item.baseId === 'grand_matron_bow')) {
    return false;
  }
  if (item.baseId === 'titan_matriarch_jav') return false;
  return (base.slot === 'merc_weapon' || base.slot === 'weapon') && spec.allowedWeaponSubs.includes(base.subType);
}

export function getMercTargetSlotForHeroGear(item: ItemEntity) {
  if (!item) return null;
  const base = BASES[item.baseId];
  if (!base) return null;
  const allowedClasses = getItemAllowedClasses(item);
  if (base.slot === 'helm' || base.slot === 'merc_helm') {
    return allowedClasses ? null : 'merc_helm';
  }
  if (base.slot === 'armor' || base.slot === 'merc_armor') {
    return allowedClasses ? null : 'merc_armor';
  }
  if (isItemCompatibleWithActiveMercWeapon(item)) return 'merc_weapon';
  return null;
}

export function switchMercenaryContract(newType: string | null) {
  if (!newType || !MERC_ARCHETYPES[newType] || newType === Game.mercType) return;
  const prevSpec = getActiveMercSpec();
  Game.mercType = newType;
  const nextSpec = getActiveMercSpec();
  Game.mercAura = nextSpec.stances[0][0];

  // 随从装备无缝迁移铁律：
  // 1) 头盔 (merc_helm) 与胸甲 (merc_armor) 四幕通用，100% 原位保留继续穿戴；
  // 2) 武器 (merc_weapon) 若与新随从武器流派兼容（如 A3铁狼 <-> A5蛮卫共用单手剑），原位保留；
  //    若不兼容（如 A2米山长柄切 A1游侠弓），优先安全退回同域公共大箱子，若大箱子满 160 格则退回随身行囊，绝不吞装备！
  const curWep = Game.equipped.merc_weapon;
  let returnedNote = '';
  if (curWep && !nextSpec.allowedWeaponSubs.includes(BASES[curWep.baseId]?.subType)) {
    Game.equipped.merc_weapon = null;
    if (Game.stash.length < 160) {
      Game.stash.unshift(curWep);
      returnedNote = `（不兼容武器【${curWep.displayName}】已安全退回公共大箱子，头盔与胸甲已原位保留）`;
    } else {
      curWep._inLockbox = false;
      Game.bag.unshift(curWep);
      if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.rebalanceDualSatchel();
      returnedNote = `（大箱子已满，原武器【${curWep.displayName}】已退回随身行囊，头盔与胸甲已原位保留）`;
    }
  } else if (curWep) {
    returnedNote = `（原武器【${curWep.displayName}】与头甲均兼容，已直接保留继承）`;
  }

  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    const sl = ChronicleRuntime.getActiveSlot();
    if (sl) {
      sl.mercType = Game.mercType;
      sl.mercAura = Game.mercAura;
    }
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  const mSt = getMercAggregatedStats();
  Game.combat.merc.maxHp = mSt.maxHp;
  Game.combat.merc.hp = mSt.maxHp;
  Game.combat.merc.elapsed = 0;
  SoundFx.cubeTransmute();
  pushLog(`契约改签：已解雇 ${prevSpec.shortTab}，雇佣【${nextSpec.name}】(${nextSpec.roleTag})${returnedNote}！`, 'text-amber-300 font-bold');
  showToast(`已切换契约随从为【${nextSpec.name}】${returnedNote}`, 'gold');
  renderAll();
}

// 八大主专精主伤害元素分流与自适应破免大板配置（彻底终结全职业共用闪电抗性单轨问题！）

export function getActiveDoctrineCode(slOpt = null) {
  const sl = slOpt || ((typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null);
  const rawDoc = sl?.charBuild?.doctrine || sl?.charBuildV2?.priDoctrine || 'A';
  const pri = sl?.primaryMastery || 'storm_sorcery';
  const plug = getMasteryPluginV2(pri);
  if (plug?.doctrines?.[rawDoc]) return rawDoc;
  return rawDoc === 'B' ? 'B' : 'A';
}

// v65 借鉴《恐怖黎明》100% 跨系伤害类型转化探测器（无递归扫描在穿装备与2件双职套，驱动破免板、同系共鸣与元素超载自适应切换！）
export function getEquippedConversionElem(): 'cold' | 'poison' | 'fire' | null {
  if (!Game || !Game.equipped) return null;
  let toCold = 0, toPoison = 0, toFire = 0;
  const setPieces = new Set<string>();
  let hasGrandeur = false;
  for (const slot of ['weapon', 'helm', 'armor', 'shield', 'amulet', 'belt_eq', 'gloves', 'boots', 'ring', 'ring_2']) {
    const it = Game.equipped[slot];
    if (!it || !it.identified || it.ethBroken) continue;
    if (it.quality === 'set' && it.setItemId) setPieces.add(it.setItemId);
    for (const m of (it.modifiers || [])) {
      if (m.stat === 'convert_phys_to_cold') toCold += m.value;
      else if (m.stat === 'convert_to_poison') toPoison += m.value;
      else if (m.stat === 'convert_phys_to_fire') toFire += m.value;
      else if (m.stat === 'set_req_reduce' && m.value > 0) hasGrandeur = true;
    }
  }
  if (setPieces.size >= 2) {
    const counts: Record<string, number> = {};
    for (const pid of setPieces) {
      const sDef = SET_ITEMS.find(x => x.id === pid);
      if (sDef) counts[sDef.setId] = (counts[sDef.setId] || 0) + 1;
    }
    for (const [famId, rawCnt] of Object.entries(counts)) {
      const fam = SET_FAMILIES[famId];
      if (!fam || rawCnt < 2) continue;
      const effCnt = rawCnt + (hasGrandeur ? 1 : 0);
      for (const tier of (fam.tiers || [])) {
        if (effCnt >= tier.req) {
          for (const [k, v] of (tier.stats || [])) {
            if (k === 'convert_phys_to_cold') toCold += v;
            else if (k === 'convert_to_poison') toPoison += v;
            else if (k === 'convert_phys_to_fire') toFire += v;
          }
        }
      }
    }
  }
  if (toCold >= 50 && toCold >= toPoison && toCold >= toFire) return 'cold';
  if (toPoison >= 50 && toPoison >= toFire) return 'poison';
  if (toFire >= 50) return 'fire';
  return null;
}

export function getActiveDamageProfile() {
  const sl = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null;
  const pri = sl ? sl.primaryMastery : 'storm_sorcery';
  const doc = getActiveDoctrineCode(sl);
  const convElem = getEquippedConversionElem();
  const isConvertibleMartial = pri === 'zealot_penitent' || pri === 'shadow_assassin' || pri === 'holy_crusader' || pri === 'valkyrie_ranger' || (pri === 'primal_druid' && doc === 'B');
  if (convElem && isConvertibleMartial) {
    if (convElem === 'cold')   return { elem: 'cold',   altElem: null, label: '霜转', shortRes: '冰',   fullRes: '凛冬夜刃(100%转冰冷渗透)', sunderTag: '破冰免板', selfResKey: 'cold_resist', convertedFromPhys: true };
    if (convElem === 'poison') return { elem: 'poison', altElem: 'magic', label: '毒转', shortRes: '毒魔', fullRes: '蚀骨毒舞(100%转剧毒酸蚀)', sunderTag: '破魔毒板', selfResKey: 'poison_resist', convertedFromPhys: true };
    if (convElem === 'fire')   return { elem: 'fire',   altElem: null, label: '炎转', shortRes: '火',   fullRes: '炎誓裁决(100%转神圣烈焰)', sunderTag: '破火免板', selfResKey: 'fire_resist', convertedFromPhys: true };
  }
  if (doc === 'B') {
    if (pri === 'storm_sorcery')     return { elem: 'cold',  altElem: 'fire',  label: '冰火', shortRes: '冰火', fullRes: '凛冬陨火(双元素取低抗)', sunderTag: '破冰火板', selfResKey: 'cold_resist' };
    if (pri === 'necrotic_artifice') return { elem: 'poison', altElem: null,   label: '剧毒', shortRes: '毒',   fullRes: '剧毒新星(瘟疫蚀骨+尸爆混伤)', sunderTag: '破魔毒板', selfResKey: 'poison_resist' };
    if (pri === 'horadric_arcanist') return { elem: 'fire',  altElem: 'phys',  label: '熔炉', shortRes: '火物', fullRes: '奇点熔炉(烈焰+引力物理取低抗)', sunderTag: '破火物板', selfResKey: 'fire_resist' };
    if (pri === 'zealot_penitent')   return { elem: 'phys',  altElem: 'magic', label: '血狂', shortRes: '物魔', fullRes: '沸血舍身(物理+纯魔破免)', sunderTag: '破物免板', selfResKey: 'phys' };
    if (pri === 'holy_crusader')     return { elem: 'phys',  altElem: 'magic', label: '圣武', shortRes: '物圣', fullRes: '热诚盾击(必中物理圣光)', sunderTag: '破物免板', selfResKey: 'phys' };
    if (pri === 'shadow_assassin')   return { elem: 'fire',  altElem: 'light', label: '炎雷', shortRes: '炎雷', fullRes: '凤凰三系(火雷双穿聚气)', sunderTag: '破电火板', selfResKey: 'lightning_resist' };
    if (pri === 'valkyrie_ranger')   return { elem: 'light', altElem: null,    label: '雷标', shortRes: '电',   fullRes: '泰坦雷标(裂变闪电穿刺)', sunderTag: '破电免板', selfResKey: 'lightning_resist' };
    if (pri === 'primal_druid')      return { elem: 'phys',  altElem: 'cold',  label: '狼熊', shortRes: '物寒', fullRes: '狼熊变形(狂怒物理撕裂)', sunderTag: '破物免板', selfResKey: 'phys' };
  }
  if (!MASTERY_DAMAGE_PROFILES[pri] || (doc !== 'A' && doc !== 'B')) {
    const v2Doc = getPrimaryDoctrineV2(pri, doc);
    if (v2Doc) {
      const sortedEls = Object.entries(v2Doc.slots.single.baseDamageWeights)
        .filter(([, w]) => (w || 0) > 0)
        .sort((a, b) => (b[1] || 0) - (a[1] || 0));
      const mainEl = (sortedEls[0]?.[0] || 'magic') as string;
      const altEl = (sortedEls[1]?.[0] || null) as string | null;
      const cnMap: Record<string, [string, string, string]> = {
        phys: ['物', '破物免板', 'phys'],
        fire: ['火', '破火免板', 'fire_resist'],
        cold: ['冰', '破冰免板', 'cold_resist'],
        light: ['电', '破电免板', 'lightning_resist'],
        magic: ['魔', '破魔毒板', 'poison_resist'],
        poison: ['毒', '破魔毒板', 'poison_resist'],
      };
      const [shortCn, sunderTag, selfResKey] = cnMap[mainEl] || cnMap.magic;
      return {
        elem: mainEl,
        altElem: altEl,
        label: shortCn,
        shortRes: shortCn,
        fullRes: `${v2Doc.name}(${shortCn}系主攻)`,
        sunderTag,
        selfResKey,
      };
    }
  }
  const base = MASTERY_DAMAGE_PROFILES[pri] || MASTERY_DAMAGE_PROFILES.storm_sorcery;
  return Object.assign({ label: base.shortRes, altElem: base.altElem || null }, base);
}

// 暗黑2经典命中率公式：CtH = clamp(2 * AR / (AR + Def) * mlvl / (mlvl + tlvl), 12%, 95%)
export function calcMonsterHitChance(mlvl: number, targetLvl: number, targetDef: number, isBoss = false, isElite = false) {
  const mL = Math.max(1, mlvl || 10);
  const tL = Math.max(1, targetLvl || 10);
  const def = Math.max(0, targetDef || 0);
  const ar = Math.round((130 + mL * 36) * (isBoss ? 1.32 : isElite ? 1.14 : 1.0));
  const cth = ((2 * ar) / Math.max(1, ar + def)) * (mL / (mL + tL));
  return Math.max(0.12, Math.min(0.95, cth));
}

export function getEffectiveHeroSkillBonus(heroStats: SkillStats | null, slOpt: { primaryMastery?: string; secondaryMastery?: string } | null = null) {
  if (!heroStats) return 0;
  if (typeof heroStats.v41_class_skill_bonus === 'number') {
    return (heroStats.all_skills || 0) + (heroStats.charm_skills || 0) + heroStats.v41_class_skill_bonus;
  }
  const sl = slOpt || ((typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null);
  const pri = sl ? sl.primaryMastery : 'storm_sorcery';
  const sec = sl ? (sl.charBuild?.secMode === 'class_expertise' ? '' : sl.secondaryMastery) : 'horadric_arcanist';
  const rawSorcSk = heroStats.sorceress_skills || 0;
  const classMatchedSorcSk = (pri === 'storm_sorcery' || pri === 'horadric_arcanist')
    ? rawSorcSk
    : (sec === 'storm_sorcery' || sec === 'horadric_arcanist' ? Math.round(rawSorcSk * 0.65) : 0);
  return (heroStats.all_skills || 0) + (heroStats.charm_skills || 0) + classMatchedSorcSk;
}

export function isRealBlockShieldEquipped() {
  const sh = Game.equipped ? Game.equipped.shield : null;
  return Boolean(sh && sh.identified && !sh.ethBroken && BASES[sh.baseId] && BASES[sh.baseId].subType === 'shield');
}

function activeBattleOrdersLevel(): number {
  const c = Game.combat;
  const bo = c?.oskillBoSnapshot;
  return bo && c.tick >= bo.startsAt && c.tick < bo.expiresAt ? bo.level : 0;
}
let _heroAggCacheKeyV43 = '';
let _heroAggCacheEqRefV43: unknown = null;
let _heroAggCacheSnapRefV43: unknown = null;
let _heroAggCacheValV43: Record<string, any> | null = null;
let _statsManualInvalidationEpochV48 = 0;

export function invalidateAggregatedStatsCacheV48(): void {
  _statsManualInvalidationEpochV48 += 1;
  _heroAggCacheValV43 = null;
  _mercAggCacheValV43 = null;
}

function computeStatsCombatBuffKeyV43(): string {
  const c: any = typeof Game !== 'undefined' ? Game.combat : null;
  const sl: any = typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized ? ChronicleRuntime.getActiveSlot() : null;
  const boLvl = activeBattleOrdersLevel();
  const s7Amp = typeof Stage7Runtime !== 'undefined' ? (Stage7Runtime.heroAmplifyTicks || 0) > 0 : false;
  const s7Ward = typeof Stage7Runtime !== 'undefined' ? (Stage7Runtime.arcaneWardTicks || 0) > 0 : false;
  const s7Conv = typeof Stage7Runtime !== 'undefined' && typeof Stage7Runtime.getActiveEnemyConvictionStrip === 'function'
    ? Stage7Runtime.getActiveEnemyConvictionStrip() : 0;
  const mask =
    ((c?.chillingArmorTicks || 0) > 0 ? 1 : 0) |
    ((c?.gravityWardTicks || 0) > 0 ? 2 : 0) |
    ((c?.shadowFadeTicks || 0) > 0 ? 4 : 0) |
    ((c?.feralRageTicks || 0) > 0 ? 8 : 0) |
    ((c?.battleCryBuffTicks || 0) > 0 ? 16 : 0) |
    ((c?.holyShieldBuffTicks || 0) > 0 ? 32 : 0) |
    ((c?.inquisitorSealTicks || 0) > 0 ? 64 : 0) |
    (c?.oskillGrizzlyAlive ? 128 : 0) |
    (!c || (c.merc?.hp ?? 1) > 0 ? 256 : 0) |
    (Game.sunderEnabled ? 512 : 0) |
    (s7Amp ? 1024 : 0) |
    (s7Ward ? 2048 : 0) |
    ((c?.mercChillingArmorTicks || 0) > 0 ? 4096 : 0);
  const cb = sl?.charBuild;
  const cbKey = cb
    ? `${cb.str ?? 0},${cb.dex ?? 0},${cb.vit ?? 0},${cb.ene ?? 0},${cb.secMode ?? ''},${cb.secDoctrine ?? ''},${cb.secInhChoiceId ?? ''},${Array.isArray(cb.priSkills) ? cb.priSkills.join('.') : ''},${Array.isArray(cb.secSkills) ? cb.secSkills.join('.') : ''}`
    : '';
  const v2Ranks = sl?.charBuildV2?.priRanks
    ? Object.entries(sl.charBuildV2.priRanks).map(([k, v]) => `${k}=${v}`).join(',')
    : '';
  const qr = sl?.questRewards;
  const qrKey = qr ? `${qr.akaraAllStats ?? 0},${qr.bonusSkillPts ?? 0},${qr.bonusBaseLife ?? 0},${qr.anyaAllRes ?? 0},${qr.larzukVouchers ?? 0},${Array.isArray(qr.completed) ? qr.completed.length : 0}` : '';
  const ig = sl?.ironGolem;
  const igKey = ig ? `${ig.uid ?? ig.name ?? 1}:${ig.fanaticismLvl ?? 0}:${ig.convictionLvl ?? 0}` : '';
  const gr: any = typeof Game !== 'undefined' ? Game.grail : null;
  const grKey = gr ? `${gr.uniques?.size ?? 0}.${gr.sets?.size ?? 0}.${gr.runewords?.size ?? 0}.${gr.runes?.size ?? 0}` : '';
  const charms = typeof Stage6Runtime !== 'undefined' && Array.isArray(Stage6Runtime.placedCharms)
    ? Stage6Runtime.placedCharms.map((ch: any) => ch?.charm?.uid ?? ch?.charm?.id ?? ch?.id ?? ch?.uid ?? '').join(',')
    : '';
  return `${_statsManualInvalidationEpochV48}:${sl?.slotId ?? ''}:${sl?.level ?? 0}:${sl?.difficulty ?? ''}:${sl?.hellTormentTier ?? 0}:${sl?.primaryMastery ?? ''}:${sl?.secondaryMastery ?? ''}:${cb?.doctrine ?? ''}:${cb?.branchChoice ?? ''}:${sl?.charBuildV2?.priDoctrine ?? ''}:${sl?.charBuildV2?.mountedOskillId ?? ''}:${cbKey}:${v2Ranks}:${qrKey}:${igKey}:${grKey}:${charms}:${Game.mercType ?? ''}:${Game.mercAura ?? ''}:${boLvl}:${s7Conv}:${mask}`;
}

export function getHeroAggregatedStats() {
  const v41Live = getRegisteredV41SessionForHostV4();
  if (v41Live) {
    const snapRef = v41Live.getCompiledLoadout();
    const compKey = typeof v41Live.getCompilationKeyV43 === 'function' ? v41Live.getCompilationKeyV43() : '';
    const dynKey = `${compKey}|${computeStatsCombatBuffKeyV43()}`;
    if (_heroAggCacheValV43 && _heroAggCacheEqRefV43 === Game.equipped && _heroAggCacheSnapRefV43 === snapRef && _heroAggCacheKeyV43 === dynKey) {
      return _heroAggCacheValV43;
    }
    const computed = computeHeroAggregatedStatsUncachedV43();
    _heroAggCacheEqRefV43 = Game.equipped;
    _heroAggCacheSnapRefV43 = snapRef;
    _heroAggCacheKeyV43 = dynKey;
    _heroAggCacheValV43 = computed;
    return computed;
  }
  return computeHeroAggregatedStatsUncachedV43();
}

function computeHeroAggregatedStatsUncachedV43() {
  const st: Record<string, any> = {
    all_skills: 0,
    charm_skills: 0,
    sorceress_skills: 0,
    faster_cast_rate: 0, // v72 移除裸装免费 20%FCR/5%FHR/8%物免，面板每一分属性完全来自真实配装与天赋基石
    faster_hit_recovery: 0,
    lightning_resist: 0,
    fire_resist: 0,
    cold_resist: 0,
    poison_resist: 0,
    all_resistances: 0,
    enhanced_defense_pct: 0,
    flat_defense: 0,
    magic_find: 50 + getGrailBonuses().bonusMf,
    keystone_synergy_pct: getGrailBonuses().grailSynergyPct || 0,
    damage_reduced_pct: 0,
    enemy_light_res_pierce: 0,
    max_life: 0,
    max_mana: 0
  };
  let rawEquippedDef = 0;
  const activeSetPieceIds = new Set();
  for (const slot of ['weapon', 'helm', 'armor', 'shield', 'amulet', 'belt_eq', 'gloves', 'boots', 'ring', 'ring_2']) {
    const it = Game.equipped[slot];
    if (!it || !it.identified || it.ethBroken) continue;
    if (it.defense) rawEquippedDef += it.defense;
    if (it.quality === 'set' && it.setItemId) {
      activeSetPieceIds.add(it.setItemId);
      if (Game.grail && Game.grail.sets) Game.grail.sets.add(it.setItemId);
    }
    const bakedItemFlatDef = Boolean(it.defense && BASES[it.baseId]?.baseDef);
    for (const m of it.modifiers) {
      // 防具本地 flat_defense 已在 finalizeItemDefenseAndDamage 计入 it.defense，避免角色汇总再次叠加
      if (m.stat === 'flat_defense' && bakedItemFlatDef) continue;
      st[m.stat] = (st[m.stat] || 0) + m.value;
    }
  }
  // 多套装家族解算（支持塔·拉夏5件套、暮光猎神4件套、荒野万兽4件套独立统计或混搭！）
  const setCountsByFamily: Record<string, number> = {};
  for (const pid of activeSetPieceIds) {
    const def = SET_ITEMS.find(x => x.id === pid);
    if (def) setCountsByFamily[def.setId] = (setCountsByFamily[def.setId] || 0) + 1;
  }
  const grandeurBonus = (st.set_req_reduce || 0) > 0 ? 1 : 0;
  const effSetCount = (rawCnt: number) => (rawCnt >= 2 ? rawCnt + grandeurBonus : rawCnt);
  const curDocForSet = typeof getActiveDoctrineCode === 'function' ? getActiveDoctrineCode() : 'A';
  st.talRashaCount = effSetCount(setCountsByFamily.tal_rasha || 0);
  st.activeSetSummary = '';
  st.hasFullSetAura = false;
  for (const pid of activeSetPieceIds) {
    const def = SET_ITEMS.find(x => x.id === pid);
    if (!def) continue;
    const famCnt = effSetCount(setCountsByFamily[def.setId] || 0);
    for (const pm of def.partialMods) {
      if (famCnt >= pm.minPieces) {
        for (const [k, v] of pm.stats) st[k] = (st[k] || 0) + v;
      }
    }
  }
  const activeSetTags = [];
  for (const [famId, rawCnt] of Object.entries(setCountsByFamily)) {
    const fam = SET_FAMILIES[famId];
    if (!fam || rawCnt < 2) continue;
    const famCnt = effSetCount(rawCnt);
    activeSetTags.push(`${fam.name.split(' ')[0]}(${rawCnt}${grandeurBonus ? '+1👑' : ''}/${fam.fullPieces})`);
    if (famCnt >= fam.fullPieces) {
      st.hasFullSetAura = true;
      if (fam.adaptiveFull && fam.adaptiveFull[curDocForSet]) {
        for (const [ak, av] of fam.adaptiveFull[curDocForSet].stats) {
          st[ak] = (st[ak] || 0) + av;
        }
      }
    }
    for (const tier of fam.tiers) {
      if (famCnt >= tier.req) {
        for (const [k, v] of tier.stats) st[k] = (st[k] || 0) + v;
      }
    }
  }
  st.activeSetSummary = activeSetTags.join(' + ');
  // v72 还原古修会正统抗性曲线：裸装体质基准 +35%（普通 0惩罚 => +35%，噩梦 -50 => -15%，地狱 -100 => 裸奔 -65%，激活护符/马拉/安雅/闪烁珠与深渊溢出储备价值！）
  const baseResAnchor = 35 + (st.all_resistances || 0);
  st.lightning_resist = baseResAnchor + (st.lightning_resist || 0);
  st.fire_resist      = baseResAnchor + (st.fire_resist || 0);
  st.cold_resist      = baseResAnchor + (st.cold_resist || 0);
  st.poison_resist    = baseResAnchor + (st.poison_resist || 0);

  if (typeof ChronicleRuntime !== "undefined") ChronicleRuntime.applyExpeditionAndMasteryModifiers(st);
  if (typeof Stage6Runtime !== 'undefined' && Array.isArray(Stage6Runtime.placedCharms)) {
    if (Stage6Runtime.placedCharms.some(p => p && p.charm && p.charm.uniqueGroup === 'torch')) {
      st.proc_firestorm_on_hit = (st.proc_firestorm_on_hit || 0) + 25;
    }
  }
  if (typeof Game !== 'undefined' && Game.combat && (Game.combat.chillingArmorTicks || 0) > 0) {
    st.enhanced_defense_pct = (st.enhanced_defense_pct || 0) + 35;
  }
  if (typeof Game !== 'undefined' && Game.combat) {
    if ((Game.combat.gravityWardTicks || 0) > 0) {
      st.damage_reduced_pct = (st.damage_reduced_pct || 0) + 15;
    }
    if ((Game.combat.shadowFadeTicks || 0) > 0) {
      st.damage_reduced_pct = (st.damage_reduced_pct || 0) + 24;
      st.lightning_resist += 48; st.fire_resist += 48; st.cold_resist += 48; st.poison_resist += 48;
    }
    if ((Game.combat.feralRageTicks || 0) > 0) {
      st.damage_reduced_pct = (st.damage_reduced_pct || 0) + 18;
      st.lightning_resist += 20; st.fire_resist += 20; st.cold_resist += 20; st.poison_resist += 20;
    }
    if ((Game.combat.battleCryBuffTicks || 0) > 0) {
      st.damage_reduced_pct = (st.damage_reduced_pct || 0) + 14;
      st.enhanced_defense_pct = (st.enhanced_defense_pct || 0) + 30;
      st.lightning_resist += 22; st.fire_resist += 22; st.cold_resist += 22; st.poison_resist += 22;
    }
    if ((Game.combat.holyShieldBuffTicks || 0) > 0) {
      st.enhanced_defense_pct = (st.enhanced_defense_pct || 0) + 40;
    }
    if ((Game.combat.inquisitorSealTicks || 0) > 0) {
      st.lightning_resist += 15; st.fire_resist += 15; st.cold_resist += 15; st.poison_resist += 15;
    }
  }

  const activeSlotObj = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
  const activeMastery = activeSlotObj ? activeSlotObj.primaryMastery : 'storm_sorcery';
  const dmgProf = getActiveDamageProfile();
  st.primaryDamageElem = dmgProf.elem;
  st.sunderBadgeTag = dmgProf.sunderTag;

  // 自适应破免大板代价（D2R 正统代价校准）：物理破免扣 12% 物免（碎骨裂隙），纯魔毒破免扣 50% 毒抗，元素破免对应扣除本系 -70% 抗性！
  if (Game.sunderEnabled) {
    if (dmgProf.selfResKey === 'phys') {
      st.damage_reduced_pct = (st.damage_reduced_pct || 0) - 12;
    } else if (dmgProf.selfResKey === 'poison_resist') {
      st.poison_resist -= 50;
    } else {
      st[dmgProf.selfResKey] -= 70;
    }
  }

  const bonusCap = Math.min(10, st.max_light_res_cap_bonus || 0);
  const maxResCap = Math.min(95, (activeMastery === 'holy_crusader' ? 85 : 75) + bonusCap);
  st.max_resist_cap = maxResCap;

  const heroLvl = activeSlotObj ? (activeSlotObj.level || 85) : 85;
  st.heroLevel = heroLvl;

  // v83 修复 #6：先完成副手第 II 套武器栏【战争召唤 CTA】战斗指挥(+1全技能)与等级里程碑(Lv.30/60/90各+1全技能)汇总，再结算依赖 all_skills 的四维属性转换与 effective_skill_bonus！
  let swapBoOskill = 0;
  for (const altSlot of ['alt_weapon', 'alt_shield']) {
    const altIt = Game.equipped ? Game.equipped[altSlot] : null;
    if (!altIt || !altIt.identified || altIt.ethBroken) continue;
    for (const m of (altIt.modifiers || [])) {
      if (m.stat === 'battle_orders_oskill') swapBoOskill += m.value;
    }
  }
  if (swapBoOskill > 0 && (st.battle_orders_oskill || 0) === 0) {
    st.all_skills = (st.all_skills || 0) + 1;
    st.cta_from_swap = true;
  }
  const lvlSkillBonus = (heroLvl >= 30 ? 1 : 0) + (heroLvl >= 60 ? 1 : 0) + (heroLvl >= 90 ? 1 : 0);
  st.all_skills = (st.all_skills || 0) + lvlSkillBonus;

  // 注入手动分配的四维属性 (力/敏/体/精) 与 35% 副专精被动技能树加成
  let allocVitLife = 0, allocEneMana = 0;
  if (Boolean(BuildSynergyCore) && activeSlotObj) {
    const b = BuildSynergyCore.ensureBuild(activeSlotObj);
    const qrStats = ensureSlotQuestRewards(activeSlotObj).akaraAllStats || 0;
    const allSkVal = st.all_skills || 0;
    const totalStr = 25 + b.str + qrStats + (st.strength || 0) + Math.floor(allSkVal * 1);
    const totalDex = 25 + b.dex + qrStats + (st.dexterity || 0) + Math.floor(allSkVal * 2);
    const totalVit = 30 + b.vit + qrStats + (st.vitality || 0);
    const totalEne = 25 + b.ene + qrStats + (st.energy || 0) + Math.floor(allSkVal * 1);
    const bonusStr = Math.max(0, totalStr - 25);
    const bonusDex = Math.max(0, totalDex - 25);
    const bonusVit = Math.max(0, totalVit - 30);
    const bonusEne = Math.max(0, totalEne - 25);

    st.total_strength = totalStr;
    st.total_dexterity = totalDex;
    st.total_vitality = totalVit;
    st.total_energy = totalEne;

    // ① 力量 (Str)：重装护甲、近战增伤与 156 君主重装统御里程碑（+4%物免 / +8%全抗 / +5%压碎，保留装备抗性与物免追求空间）
    st.enhanced_damage_pct = (st.enhanced_damage_pct || 0) + Math.round(bonusStr * 0.9);
    st.flat_defense = (st.flat_defense || 0) + Math.round(bonusStr * 2.5) + Math.round(totalDex * 1.5);
    if (totalStr >= 156) {
      st.damage_reduced_pct = (st.damage_reduced_pct || 0) + 4;
      st.crushing_blow_pct = (st.crushing_blow_pct || 0) + 5;
      st.lightning_resist += 8;
      st.fire_resist += 8;
      st.cold_resist += 8;
      st.poison_resist += 8;
      st.monarch_156_unlocked = true;
    }

    // ② 敏捷 (Dex)：全系暴击率 (+0.12%/点，上限+32%) + 持盾格挡 / 刺客十字双爪格挡 / 苦修双刃招架 / 无盾身法闪避 + 136 幻化剑圣里程碑
    const hasRealShield = isRealBlockShieldEquipped();
    const mainEq = Game.equipped ? Game.equipped.weapon : null;
    const offEq = Game.equipped ? Game.equipped.shield : null;
    const mainValidWep = !!mainEq && mainEq.identified && !mainEq.ethBroken && BASES[mainEq.baseId]?.slot === 'weapon';
    const offValidWep = !!offEq && offEq.identified && !offEq.ethBroken && BASES[offEq.baseId]?.slot === 'weapon';
    const isAsnDualClaw = activeMastery === 'shadow_assassin' && mainValidWep && offValidWep && CLAW_BASE_IDS.includes(mainEq.baseId) && CLAW_BASE_IDS.includes(offEq.baseId);
    const isZealotDualWep = activeMastery === 'zealot_penitent' && mainValidWep && offValidWep && WARRIOR_DUAL_WIELD_BASE_IDS.includes(mainEq.baseId) && WARRIOR_DUAL_WIELD_BASE_IDS.includes(offEq.baseId);
    const isRangerDualXbow = activeMastery === 'valkyrie_ranger' && mainValidWep && offValidWep && HAND_XBOW_BASE_IDS.includes(mainEq.baseId) && HAND_XBOW_BASE_IDS.includes(offEq.baseId);

    st.dual_wield_active = Boolean(isAsnDualClaw || isZealotDualWep || isRangerDualXbow);
    st.dual_wield_mode = isAsnDualClaw ? 'dual_claw' : (isZealotDualWep ? 'warrior_twin' : (isRangerDualXbow ? 'dual_xbow' : ''));
    st.offhand_weapon_damage = (st.dual_wield_active && Array.isArray(offEq?.weaponDamage)) ? [offEq.weaponDamage[0], offEq.weaponDamage[1]] : null;

    if (isAsnDualClaw) {
      // 古修会正统刺客【十字双爪武器格挡 Weapon Block】：需高敏/技能积累逼近 56% 上限
      st.weapon_block_pct = Math.min(56, 32 + Math.floor(bonusDex * 0.075));
      st.increased_attack_speed = (st.increased_attack_speed || 0) + 10;
      st.martial_sentry_sync_pct = (st.martial_sentry_sync_pct || 0) + 18;
    } else if (isZealotDualWep) {
      // 亚瑞特苦修狂战士【双持单手/巨神剑特权】
      st.weapon_block_pct = Math.min(38, 22 + Math.floor(bonusDex * 0.065));
      st.increased_attack_speed = (st.increased_attack_speed || 0) + 12;
      st.faster_run_walk = (st.faster_run_walk || 0) + 15;
    } else if (isRangerDualXbow) {
      // 双枪净化者【双持机括手弩特权】
      st.weapon_block_pct = Math.min(36, 20 + Math.floor(bonusDex * 0.065));
      st.increased_attack_speed = (st.increased_attack_speed || 0) + 12;
      st.pierce_arrow_pct = (st.pierce_arrow_pct || 0) + 18;
    } else {
      st.weapon_block_pct = 0;
    }

    // v72 古修会正统等级与敏捷双挂钩盾牌格挡率：floor((盾基底 + 神圣之盾 + 装备/套装格挡加成) * (Dex - 15) / (2 * cLvl))
    const setShieldBlkBonus = hasRealShield ? (st.shield_block_pct || 0) : 0;
    const rawShieldBase = hasRealShield ? (SHIELD_BASE_BLOCK_MAP[offEq?.baseId || 'monarch'] || 42) : 0;
    const holyShieldAdd = (hasRealShield && activeMastery === 'holy_crusader') ? 32 : 0;
    st.raw_shield_base_block = rawShieldBase + holyShieldAdd + (st.shield_block_bonus_pct || 0) + setShieldBlkBonus;
    st.shield_block_pct = hasRealShield
      ? calcD2ShieldBlockPct(rawShieldBase + holyShieldAdd, (st.shield_block_bonus_pct || 0) + setShieldBlkBonus, totalDex, heroLvl)
      : 0;
    st.dex_dodge_pct = !hasRealShield
      ? Math.min(22, Math.floor(bonusDex * 0.10))
      : 0;
    st.crit_deadly_pct = (st.crit_deadly_pct || 0) + Math.min(28, Math.floor(bonusDex * 0.11));
    st.crushing_blow_pct = (st.crushing_blow_pct || 0) + Math.floor(bonusDex / 22);
    if (totalDex >= 136) {
      st.increased_attack_speed = (st.increased_attack_speed || 0) + 10;
      st.crushing_blow_pct = (st.crushing_blow_pct || 0) + 6;
      st.dex_136_unlocked = true;
    }

    // ③ 体力 (Vit)：高额基础生命（吃 CTA 与橡木智者二次乘算）+ 硬直韧性 FHR (+1% / 14点)
    allocVitLife = bonusVit * 4.5;
    st.faster_hit_recovery = (st.faster_hit_recovery || 0) + Math.floor(bonusVit / 14);

    // ④ 精力 (Ene) — Core-Sim v2 桶2加法平权：废除旧版 1.85x 独立法伤总乘区后门，与武学力量(+0.9%/点)、远程敏捷(+1.0%/点)统一归入桶 2 加法池 (+1.0%/点)！
    allocEneMana = bonusEne * 4.0;
    st.mana_regen_pct = (st.mana_regen_pct || 0) + Math.round(bonusEne * 1.2);
    st.faster_cast_rate = (st.faster_cast_rate || 0) + Math.min(12, Math.floor(bonusEne * 0.05));
    st.increased_attack_speed = (st.increased_attack_speed || 0) + Math.min(8, Math.floor(bonusEne * 0.04));
    st.v2_caster_ene_inc_pct = Math.round(bonusEne * 1.0);
    st.energy_spell_mult = 1.0;
    st.energy_martial_enchant_mult = 1.0;
    if (totalEne >= 120) {
      st.faster_cast_rate = (st.faster_cast_rate || 0) + 6;
      st.meditation_es_ratio = Math.min(0.32, 0.22 + Math.floor((totalEne - 120) / 35) * 0.02);
      st.ene_120_unlocked = true;
    } else {
      st.meditation_es_ratio = 0;
    }

    // Secondary passives, conversion and inheritance belong to the battle world, not the legacy panel.
    const drCapHere = activeMastery === 'shadow_assassin' ? 60 : 50;
    const {spentPrimary,spentSecondary,secondaryPoints} = inspectHostAllocationV4(activeSlotObj);
    st.sub_mastery_more_mult = 1;
    st.sub_conversion_alpha = 0;

    // Build strict 6-element independent pierce & additive inc% vectors
    const gearElemVectors = classifyEquippedElemPierceAndIncV2(Game.equipped || {}, (dmgProf.elem as any) || 'light');
    st.pierce_by_elem = {...gearElemVectors.gearPierceByElem};
    st.pierce_all_elem = gearElemVectors.gearPierceAllElem;
    st.inc_dmg_by_elem = {...gearElemVectors.gearIncByElem};
    st.inc_dmg_all_v2 = st.inc_dmg_all || 0;

    // 5th-Slot Oskill live resolution from main & weapon-swap gear
    const mainWepBaseId = mainEq?.baseId || '';
    const mainWepTag = CLAW_BASE_IDS.includes(mainWepBaseId) ? 'claw' : (BASES[mainWepBaseId]?.subType || null);
    const oskillSources = extractOskillSourcesFromEquippedMapV2(Game.equipped || {});
    const nativeDoctrine = getPrimaryDoctrineV2(activeMastery, activeSlotObj.charBuildV2?.priDoctrine || 'A');
    const nativeRanks = Object.fromEntries(Object.values(nativeDoctrine.slots).map(skill =>
      [skill.id, activeSlotObj.charBuildV2?.priRanks[skill.id] || 0]));
    const availOskills = resolveAvailableOskillMountsV2({
      nativeRanks,
      allSkillsBonus: st.all_skills || 0,
      sources: oskillSources,
      activeMainWeaponTag: mainWepTag,
    });
    const mountedOskill = selectMountedFifthSlotOskillV2(
      availOskills,
      activeSlotObj.charBuildV2?.mountedOskillId || null
    );
    st.available_oskills_v2 = availOskills;
    st.mounted_oskill_v2 = mountedOskill;
    if (mountedOskill && mountedOskill.eligibleToActivate && mountedOskill.spec.activeBuffEffects) {
      const oskillAlwaysOrActive =
        (mountedOskill.oskillId === 'oskill_ancient_grizzly' && Boolean(Game.combat?.oskillGrizzlyAlive)) ||
        mountedOskill.spec.gambitCategory === 'blink_mobility' ||
        (mountedOskill.oskillId === 'oskill_inquisitor_seal' && Boolean(Game.combat && (Game.combat.inquisitorSealTicks || 0) > 0));
      if (oskillAlwaysOrActive) {
        const oMods = mountedOskill.spec.activeBuffEffects(mountedOskill.effectiveSkillLevel);
        if (oMods.phys_dr_pct) st.damage_reduced_pct = Math.min(drCapHere, (st.damage_reduced_pct || 0) + oMods.phys_dr_pct);
        if (oMods.inc_dmg_all) st.inc_dmg_all_v2 = (st.inc_dmg_all_v2 || 0) + oMods.inc_dmg_all;
        if (oMods.pierce_all_elem) st.pierce_all_elem = (st.pierce_all_elem || 0) + oMods.pierce_all_elem;
        if (oMods.frw_pct) st.faster_run_walk = (st.faster_run_walk || 0) + oMods.frw_pct;
        if (oMods.dodge_pct) st.v2_sec_dodge_pct = (st.v2_sec_dodge_pct || 0) + oMods.dodge_pct;
        if (oMods.pack_intercept_pct) st.v2_sec_intercept_pct = (st.v2_sec_intercept_pct || 0) + oMods.pack_intercept_pct;
        if (oMods.inc_minion_construct_pct) st.summon_pack_power_pct = (st.summon_pack_power_pct || 0) + oMods.inc_minion_construct_pct;
        if (oMods.flat_shield_ward) st.flat_shield_ward = (st.flat_shield_ward || 0) + oMods.flat_shield_ward;
      }
    }

    // Keep legacy panel field `enemy_light_res_pierce` reflecting only the hero's primary element pierce (never omni-pierce!)
    const priElemHere = (dmgProf.elem as keyof typeof st.pierce_by_elem) || 'light';
    const priTriAll = (priElemHere === 'fire' || priElemHere === 'cold' || priElemHere === 'light') ? (st.pierce_all_elem || 0) : 0;
    st.enemy_light_res_pierce = (st.pierce_by_elem[priElemHere] || 0) + priTriAll;
    st._syncedMainPierce = st.enemy_light_res_pierce;
    st.sec_cross_skill_rank = secondaryPoints.inh;
    st.sec_doctrine = b.secDoctrine;
    st.sec_allocated_total = spentSecondary;
    st.keystone_awakened = spentPrimary >= 10 && spentSecondary >= 6 && secondaryPoints.k >= 1;
    st.sec_manifested = false;
  }
  st.effective_skill_bonus = getEffectiveHeroSkillBonus(st, activeSlotObj);

  const mercAlive = !Game.combat || Game.combat.merc.hp > 0;
  const curMercStance = mercAlive ? ensureValidMercStance() : '';
  const hasGlacialWard = Boolean(mercAlive && Game.mercType === 'act3_ironwolf' && curMercStance === 'glacial_ward');

  // 先汇总所有抗性加成（含净咒护体等临时状态），再统一计算未封顶抗性、敌方剥离与最终上限
  if (typeof Stage7Runtime !== "undefined") Stage7Runtime.applyHeroStatusModifiers(st);

  st.uncapped_lightning_resist = st.lightning_resist;
  st.uncapped_fire_resist = st.fire_resist;
  st.uncapped_cold_resist = st.cold_resist;
  st.uncapped_poison_resist = st.poison_resist;

  const enemyConvStrip = (typeof Stage7Runtime !== "undefined") ? Stage7Runtime.getActiveEnemyConvictionStrip() : 0;
  const enemyLrCurseStrip = (typeof MonsterEcologyRuntime !== "undefined") ? MonsterEcologyRuntime.getCurseLowerResistStrip() : 0;
  st.enemy_conviction_strip = enemyConvStrip;
  st.enemy_lr_curse_strip = enemyLrCurseStrip;
  // 原版信念审判剥离火/冰/电三系抗性；敌方【降低抵抗】死灵诅咒同时剥离火/冰/电/毒四系抗性！
  let dynMaxResCap = Math.min(90, (activeMastery === 'holy_crusader' ? 85 : 75) + Math.min(10, st.max_light_res_cap_bonus || 0));
  if (hasGlacialWard) {
    st.max_light_res_cap_bonus = (st.max_light_res_cap_bonus || 0) + 5;
    dynMaxResCap = Math.min(95, dynMaxResCap + 5);
  }
  st.max_resist_cap = dynMaxResCap;
  st.lightning_resist = Math.max(-100, Math.min(dynMaxResCap, st.uncapped_lightning_resist - enemyConvStrip - enemyLrCurseStrip));
  st.fire_resist      = Math.max(-100, Math.min(dynMaxResCap, st.uncapped_fire_resist - enemyConvStrip - enemyLrCurseStrip));
  st.cold_resist      = Math.max(-100, Math.min(dynMaxResCap, st.uncapped_cold_resist - enemyConvStrip - enemyLrCurseStrip));
  st.poison_resist    = Math.max(-100, Math.min(dynMaxResCap, st.uncapped_poison_resist - enemyLrCurseStrip));

  if (activeMastery === 'shadow_assassin') {
    const avgUncapped = Math.floor((st.uncapped_lightning_resist + st.uncapped_fire_resist + st.uncapped_cold_resist) / 3);
    const fadeDr = Math.max(0, Math.min(25, Math.floor(Math.max(0, avgUncapped) / 6)));
    st.fade_bonus_dr = fadeDr;
    st.damage_reduced_pct = Math.min(60, (st.damage_reduced_pct || 0) + fadeDr);
  }

  // 计算主角真实总防御力 (Total Defense) 与暗黑2同级精英闪避预期率！
  const hasEqShield = isRealBlockShieldEquipped();
  const holyShieldDefPct = (activeMastery === 'holy_crusader' && hasEqShield) ? 55 : 0;
  const glacialDefPct = hasGlacialWard ? 35 : 0;
  const globalDefBonusPct = Math.round((st.enhanced_defense_pct || 0) * 0.25) + holyShieldDefPct + glacialDefPct;
  st.total_defense = Math.max(120, Math.round((110 + heroLvl * 9 + rawEquippedDef + (st.flat_defense || 0)) * (1 + globalDefBonusPct / 100)));
  st.est_evade_pct = Math.round((1 - calcMonsterHitChance(heroLvl, heroLvl, st.total_defense, false, true)) * 100);
  // v66 校准《恐怖黎明》荆棘护甲转主攻 (RATA)：采用 sqrt(总护甲) 边际递减曲线 + 格挡率折算并设 460 毕业软上限，与《悔恨》(+400)同档平权且防后期线性爆炸！
  st.rata_flat_damage = (st.rata_thorns_pct || 0) > 0
    ? Math.min(460, Math.round((Math.sqrt(st.total_defense) * 4.1 + (st.shield_block_pct || 0) * 2.15) * ((st.rata_thorns_pct || 0) / 24)))
    : 0;

  // 随从契约姿态、随从光环装备（如【信心】神弓）及死灵【狂热钢铁石魔】对全队的实时协同注入！
  const mWep = Game.equipped.merc_weapon;
  const mercHasFanaticism = mercAlive && mWep && mWep.identified && (mWep.modifiers || []).some(m => m.stat === 'fanaticism_aura_lvl' && m.value > 0);
  const golemHasFanaticism = Boolean(activeSlotObj && activeSlotObj.ironGolem && (activeSlotObj.ironGolem.fanaticismLvl || 0) > 0);
  if ((st.fanaticism_aura_lvl || 0) > 0 || mercHasFanaticism || golemHasFanaticism) {
    st.fanaticism_active = true;
    st.increased_attack_speed = (st.increased_attack_speed || 0) + 35;
    st.enhanced_damage_pct = (st.enhanced_damage_pct || 0) + 180;
    st.summon_pack_power_pct = (st.summon_pack_power_pct || 0) + 45;
  }
  let mercBoLifePct = 0;
  if (mercAlive) {
    const mStance = curMercStance;
    if (Game.mercType === 'act1_rogue' && mStance === 'inner_sight') {
      st.crit_deadly_pct = (st.crit_deadly_pct || 0) + 18;
    } else if (Game.mercType === 'act2_desert' && mStance === 'might') {
      st.enhanced_damage_pct = (st.enhanced_damage_pct || 0) + 45;
      st.summon_pack_power_pct = (st.summon_pack_power_pct || 0) + 35;
    } else if (Game.mercType === 'act3_ironwolf') {
      if (mStance === 'enchant_pack') {
        st.summon_pack_power_pct = (st.summon_pack_power_pct || 0) + 45;
        st.keystone_synergy_pct = (st.keystone_synergy_pct || 0) + 16;
      } else if (mStance === 'glacial_ward') {
        st.damage_reduced_pct = Math.min(activeMastery === 'shadow_assassin' ? 60 : 50, (st.damage_reduced_pct || 0) + 10);
        st.mana_regen_pct = (st.mana_regen_pct || 0) + 35;
      }
    } else if (Game.mercType === 'act5_barbarian' && mStance === 'arreat_bo') {
      mercBoLifePct = 25;
      st.faster_hit_recovery = (st.faster_hit_recovery || 0) + 30;
    }
  }
  // 朔风游侠主修特权（副修游侠不再 0 点白送 25% 穿刺与 18% 闪避，统一由 v2 节点按投入点线性提供！）
  if (activeMastery === 'valkyrie_ranger') {
    const bonusDex = Math.max(0, (st.total_dexterity || 25) - 25);
    st.enhanced_damage_pct = (st.enhanced_damage_pct || 0) + Math.round(bonusDex * 1.0);
    st.pierce_arrow_pct = Math.min(100, 45 + (st.pierce_arrow_pct || 0) + Math.floor(bonusDex * 0.35));
  }
  st.dodge_pct = Math.min(45, (activeMastery === 'valkyrie_ranger' ? 38 : 0) + (st.v2_sec_dodge_pct || 0));
  st.pack_intercept_pct = Math.min(45, (activeMastery === 'primal_druid' ? 36 : 0) + (st.v2_sec_intercept_pct || 0));
  // 荒野古祭司主修特权 +35% 橡木智者；副修橡木与先祖战旗严格读取 v2 已投入节点/18点显化（0点严格为 0%！）
  const oakPct = (activeMastery === 'primal_druid' ? 35 : 0) + (st.v2_sec_life_more_pct || 0);
  st.oak_sage_pct = oakPct;
  // v43 统一百分比防溢出硬护栏（防止高配装+24点副修叠加越过暗黑2机制上限）
  st.damage_reduced_pct = Math.max(-100, Math.min(activeMastery === 'shadow_assassin' ? 60 : 50, Math.round(st.damage_reduced_pct || 0)));
  st.crushing_blow_pct = Math.max(0, Math.min(95, Math.round(st.crushing_blow_pct || 0)));
  st.crit_deadly_pct = Math.max(0, Math.min(100, Math.round(st.crit_deadly_pct || 0)));
  st.open_wounds_chance_pct = Math.max(0, Math.min(100, Math.round(st.open_wounds_chance_pct || 0)));
  st.pierce_arrow_pct = Math.max(0, Math.min(100, Math.round(st.pierce_arrow_pct || 0)));
  st.enemy_light_res_pierce = Math.max(0, Math.min(95, Math.round(st.enemy_light_res_pierce || 0)));

  // 确保最终全技能缓存字段与已汇总的 st.all_skills 严格一致
  st.effective_skill_bonus = getEffectiveHeroSkillBonus(st, activeSlotObj);
  const questLifeBonus = activeSlotObj ? (ensureSlotQuestRewards(activeSlotObj).bonusBaseLife || 0) : 0;
  st.quest_base_life = questLifeBonus;
  const baseLifeFromLvl = 240 + heroLvl * 8 + allocVitLife + questLifeBonus;
  const baseManaFromLvl = 150 + heroLvl * 5.5 + allocEneMana;
  // Core-Sim v2 CTA Battle Orders Snapshot Rule (`docs/CORE_SIM_V2.md`):
  // Empty 5th slot never auto-casts; BO life/mana multiplier applies ONLY during the 120s snapshot after cast completion,
  // using the cast-time effective level (learned `pen_battle_orders_cry` caps grant at +3; unlearned uses full grant).
  const snapBoLv = activeBattleOrdersLevel();
  const boBuffActive = snapBoLv > 0;
  const ctaPct = boBuffActive ? Math.min(72, 26 + snapBoLv * 3) : 0;
  const effBoPct = Math.max(ctaPct, mercBoLifePct) + (ctaPct > 0 && mercBoLifePct > 0 ? 10 : 0);
  const boMult = (1 + effBoPct / 100) * (1 + oakPct / 100);
  st.battle_orders_pct = boBuffActive ? ctaPct : 0;
  st.maxHp = Math.round((baseLifeFromLvl + st.max_life * 2) * boMult);
  st.maxMana = Math.round((baseManaFromLvl + st.max_mana * 2) * (boMult / (1 + oakPct / 100)));
  overlayV41StatsOntoHeroAggregatedV4(st);
  return st;
}

let _mercAggCacheKeyV43 = '';
let _mercAggCacheEqRefV43: unknown = null;
let _mercAggCacheSnapRefV43: unknown = null;
let _mercAggCacheValV43: Record<string, any> | null = null;

export function getMercAggregatedStats() {
  const v41Live = getRegisteredV41SessionForHostV4();
  if (v41Live) {
    const snapRef = v41Live.getCompiledLoadout();
    const compKey = typeof v41Live.getCompilationKeyV43 === 'function' ? v41Live.getCompilationKeyV43() : '';
    const dynKey = `${compKey}|${computeStatsCombatBuffKeyV43()}`;
    if (_mercAggCacheValV43 && _mercAggCacheEqRefV43 === Game.equipped && _mercAggCacheSnapRefV43 === snapRef && _mercAggCacheKeyV43 === dynKey) {
      return _mercAggCacheValV43;
    }
    const computed = computeMercAggregatedStatsUncachedV43();
    _mercAggCacheEqRefV43 = Game.equipped;
    _mercAggCacheSnapRefV43 = snapRef;
    _mercAggCacheKeyV43 = dynKey;
    _mercAggCacheValV43 = computed;
    return computed;
  }
  return computeMercAggregatedStatsUncachedV43();
}

function computeMercAggregatedStatsUncachedV43() {
  const spec = getActiveMercSpec();
  const aura = ensureValidMercStance();
  const activeSlForMerc = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
  const heroLvl = activeSlForMerc ? (activeSlForMerc.level || 85) : 85;
  const baseElemRes = Math.min(66, (spec.id === 'act3_ironwolf' ? 48 : 34) + Math.floor(heroLvl * 0.36));
  const innateLeech = spec.id === 'act5_barbarian' ? 6 : (spec.id === 'act2_desert' ? 3.5 : (spec.id === 'act1_rogue' ? 2.5 : 0));
  const st: Record<string, any> = {
    mercType: spec.id,
    mercName: spec.name,
    heroLevel: heroLvl,
    aura,
    faster_cast_rate: 0,
    increased_attack_speed: (spec.id === 'act5_barbarian' && aura === 'frenzy_slayer') ? 35 : 0,
    life_leech_pct: innateLeech,
    conviction_aura_lvl: 0,
    meditation_aura_lvl: 0,
    fanaticism_aura_lvl: 0,
    enemy_light_res_pierce: (spec.id === 'act3_ironwolf' && aura === 'static_breach') ? 18 : 0,
    crushing_blow_pct: (spec.id === 'act5_barbarian' && aura === 'frenzy_slayer') ? 25 : 0,
    open_wounds_chance_pct: (spec.id === 'act1_rogue' && aura === 'flame_pierce') ? 40 : ((spec.id === 'act5_barbarian' && aura === 'frenzy_slayer') ? 55 : 0),
    damage_reduced_pct: spec.baseDr || 8,
    all_resistances: baseElemRes,
    fire_resist: baseElemRes,
    lightning_resist: baseElemRes,
    cold_resist: baseElemRes,
    poison_resist: baseElemRes,
    max_resist_cap: 75,
    defense: Math.round(420 + heroLvl * 14),
    wsm: -10,
    flat_grief_damage: 0,
    dmg: [160, 340],
    maxHp: Math.round((920 + heroLvl * 27) * (spec.hpMult || 1.0)),
    enemySlowFactor: (spec.id === 'act2_desert' && aura === 'holy_freeze') ? 0.76 : ((spec.id === 'act1_rogue' && aura === 'freezing_volley') ? 0.78 : 1.0),
    enemyDmgReductionFactor: (spec.id === 'act5_barbarian' && aura === 'battle_cry') ? 0.78 : 1.0,
    enemyPhysResStrip: (spec.id === 'act5_barbarian' && aura === 'battle_cry') ? 25 : ((spec.id === 'act1_rogue' && aura === 'inner_sight') ? 15 : 0)
  };
  let totalEdPct = (spec.id === 'act2_desert' && aura === 'might') ? 115 : 0;
  let mercBonusDefPct = 0;
  let mercBonusStr = 0;
  let mercHpPctBonus = 0;
  const mercBaseMin = Math.round(14 + heroLvl * (spec.isCaster ? 1.05 : 0.85));
  const mercBaseMax = Math.round(28 + heroLvl * (spec.isCaster ? 2.10 : 1.75));
  let rawWepDmg = [mercBaseMin, mercBaseMax];
  for (const slot of ['merc_weapon', 'merc_helm', 'merc_armor']) {
    const it = Game.equipped[slot];
    if (!it || !it.identified || it.ethBroken) continue;
    const base = BASES[it.baseId];
    if (slot === 'merc_weapon') {
      st.wsm = base ? (base.wsm || 0) : 0;
      if (it.weaponDamage) rawWepDmg = [it.weaponDamage[0], it.weaponDamage[1]];
    }
    if (it.defense) st.defense += it.defense;
    const mercBakedFlatDef = Boolean(it.defense && base?.baseDef);
    for (const m of (it.modifiers || [])) {
      if (m.stat === 'enhanced_damage_pct') totalEdPct += m.value;
      else if (m.stat === 'all_resistances') {
        st.fire_resist += m.value;
        st.lightning_resist += m.value;
        st.cold_resist += m.value;
        st.poison_resist += m.value;
      } else if (m.stat === 'fire_resist') st.fire_resist += m.value;
      else if (m.stat === 'lightning_resist') st.lightning_resist += m.value;
      else if (m.stat === 'cold_resist') st.cold_resist += m.value;
      else if (m.stat === 'poison_resist') st.poison_resist += m.value;
      else if (m.stat === 'max_life') st.maxHp += Math.round(m.value * 2.2);
      else if (m.stat === 'vitality') st.maxHp += Math.round(m.value * 3.5);
      else if (m.stat === 'strength') { mercBonusStr += m.value; totalEdPct += Math.round(m.value * 0.6); }
      else if (m.stat === 'all_attributes') {
        st.maxHp += Math.round(m.value * 3.5);
        mercBonusStr += m.value;
        totalEdPct += Math.round(m.value * 0.6);
      }
      else if (m.stat === 'max_life_pct' || m.stat === 'battle_orders_pct') mercHpPctBonus += m.value;
      else if (m.stat === 'enhanced_defense_pct') mercBonusDefPct += m.value;
      else if (m.stat === 'flat_defense') { if (!mercBakedFlatDef) st.defense += m.value; }
      else st[m.stat] = (st[m.stat] || 0) + m.value;
    }
  }
  st.defense += Math.round(mercBonusStr * 1.5);

  // 全队生命/防御增益同步辐射契约随从：主角主副手 CTA 战斗体制、太古德鲁伊橡木智者灵气与苦修者亚瑞特战吼
  const heroBoLvl = activeBattleOrdersLevel();
  if (heroBoLvl > 0) {
    mercHpPctBonus += Math.round((20 + heroBoLvl * 2.5) * 0.65);
  }
  if (activeSlForMerc && activeSlForMerc.primaryMastery === 'primal_druid') {
    mercHpPctBonus += 18;
  } else if (activeSlForMerc && activeSlForMerc.charBuild?.secMode !== 'class_expertise' && activeSlForMerc.secondaryMastery === 'primal_druid') {
    const heroStForMerc = getHeroAggregatedStats();
    mercHpPctBonus += Math.round((heroStForMerc.v2_sec_life_more_pct || 0) * 0.6);
  }
  if (Game.combat && (Game.combat.battleCryBuffTicks || 0) > 0) {
    mercHpPctBonus += 14;
    mercBonusDefPct += 25;
    st.damage_reduced_pct += 8;
  }
  if (Game.combat && (Game.combat.holyShieldBuffTicks || 0) > 0) {
    mercBonusDefPct += 18;
  }

  const golemFanatForMerc = Boolean(activeSlForMerc && activeSlForMerc.ironGolem && (activeSlForMerc.ironGolem.fanaticismLvl || 0) > 0);
  if (st.fanaticism_aura_lvl > 0 || golemFanatForMerc) {
    st.increased_attack_speed += 35;
    totalEdPct += 220;
  }
  const heroBondActive = (() => {
    for (const sKey of ['weapon', 'helm', 'armor', 'shield', 'amulet', 'belt_eq', 'gloves', 'boots', 'ring', 'ring_2']) {
      const hIt = Game.equipped && Game.equipped[sKey];
      if (hIt && hIt.identified && !hIt.ethBroken && Array.isArray(hIt.modifiers) && hIt.modifiers.some(m => m.stat === 'ks_merc_bond' && m.value > 0)) {
        return true;
      }
    }
    return false;
  })();
  const anyBondActive = Boolean(heroBondActive || (st.ks_merc_bond || 0) > 0);
  if (anyBondActive) {
    st.increased_attack_speed += 25;
    st.damage_reduced_pct += 12;
    mercHpPctBonus += 15;
    st.ks_merc_bond_active = true;
  }
  if (mercBonusDefPct > 0) {
    st.defense = Math.round(st.defense * (1 + mercBonusDefPct / 100));
  }
  if (mercHpPctBonus > 0) {
    st.maxHp = Math.round(st.maxHp * (1 + mercHpPctBonus / 100));
  }
  st.team_hp_bonus_pct = mercHpPctBonus;
  const bondMult = anyBondActive ? 1.65 : 1.0;
  const mult = (spec.isCaster
    ? (1 + (45 + (st.all_skills || 0) * 18 + st.faster_cast_rate * 0.75) / 100)
    : (1 + (55 + totalEdPct * 0.52) / 100)) * bondMult;
  const griefFlat = Math.round((st.flat_grief_damage || 0) * 0.55);
  st.dmg = [Math.floor((rawWepDmg[0] + griefFlat) * mult), Math.floor((rawWepDmg[1] + griefFlat) * mult)];
  const mercResCap = Math.min(85, 75 + (st.max_all_resist || 0));
  st.max_resist_cap = mercResCap;
  st.fire_resist = Math.max(-60, Math.min(mercResCap, Math.round(st.fire_resist)));
  st.lightning_resist = Math.max(-60, Math.min(mercResCap, Math.round(st.lightning_resist)));
  st.cold_resist = Math.max(-60, Math.min(mercResCap, Math.round(st.cold_resist)));
  st.poison_resist = Math.max(-60, Math.min(mercResCap, Math.round(st.poison_resist)));
  st.all_resistances = Math.round((st.fire_resist + st.lightning_resist + st.cold_resist + st.poison_resist) / 4);
  st.damage_reduced_pct = Math.min(50, st.damage_reduced_pct);
  overlayV41StatsOntoMercAggregatedV4(st);
  if (Game.combat && (Game.combat.mercChillingArmorTicks || 0) > 0) {
    st.defense = Math.round(Number(st.defense || 0) * 1.18);
  }
  return st;
}

export function buildExpeditionMap() {
  const tzBoost = Game.atlasRanks.at_tz_surge * 2;
  Game.mapNodes = [
    { idx: 0, name: '冰冷之原 · 恐怖地带', type: 'tz', lvl: 87 + tzBoost, mod: '恐怖裂隙怪物等级提升 · 精英掉世界之石碎片' },
    { idx: 1, name: '遗忘高塔 · 第五层', type: 'rune', lvl: 85 + tzBoost, mod: '女伯爵秘藏：高号符文掉落权重 ×2.5' },
    { idx: 2, name: '混沌避难所 · 封印金怪群', type: 'elite', lvl: 88 + tzBoost, mod: '顽固闪电强化金怪 (120%原始电抗)' },
    { idx: 3, name: '赫拉迪姆先祖营地', type: 'camp', lvl: 85, mod: '点击自动将随身战利品安全存入永久箱并补满腰带' },
    { idx: 4, name: '世界之石大殿 · 巴尔王座', type: 'boss', lvl: 91 + tzBoost, mod: '终局魔神：必掉永恒余烬与高阶 TC87 战利品' }
  ];
  Game.currentNodeIndex = 0;
  spawnWaveForCurrentNode();
}

export function getPrimaryUtilitySkillRanks(heroStats: SkillStats | null) {
  const sl = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null;
  const b = (Boolean(BuildSynergyCore) && sl) ? BuildSynergyCore.ensureBuild(sl) : null;
  const rawR0 = b ? (b.priSkills?.[0] || 0) : 0;
  const rawR1 = b ? (b.priSkills?.[1] || 0) : 0;
  const gearSk = getEffectiveHeroSkillBonus(heroStats, sl);
  const slotSoftT = Math.max(0, Math.floor(Number(heroStats?.v41_slot_soft?.T || 0)));
  const slotSoftP = Math.max(0, Math.floor(Number(heroStats?.v41_slot_soft?.P || 0)));
  const eff0 = Math.min(36, (rawR0 > 0 ? rawR0 + Math.floor(gearSk * 0.5) : Math.floor(gearSk * 0.25)) + slotSoftT);
  const eff1 = Math.min(36, (rawR1 > 0 ? rawR1 + Math.floor(gearSk * 0.5) : Math.floor(gearSk * 0.25)) + slotSoftP);
  return {
    r0: eff0,
    r1: eff1,
    rawR0,
    rawR1,
    curseElemPierce: Math.min(75, 41 + rawR0 + Math.floor(eff0 * 0.35)),
    cursePhysPierce: Math.min(80, 50 + Math.round(eff0 * 0.85)),
    curseMagicPierce: Math.min(62, 35 + Math.round(eff0 * 0.75)),
    curseDurationTicks: Math.round((20 + eff0 * 0.55) * 25),
    staticCutRatio: Math.min(0.25, (14 + eff1 * 0.35) / 100),
    staticFloorRatio: (() => {
      const dId = getActiveDifficultySpec().id;
      const baseFloor = dId === 'hell' ? 0.52 : (dId === 'nightmare' ? 0.38 : 0.25);
      return Math.max(dId === 'hell' ? 0.44 : 0.20, baseFloor - eff1 * 0.0028);
    })()
  };
}

type CombatTarget = Pick<SpawnedUiEnemyV42, 'hp' | 'lowerResistTicks'> & {
  resistances?: readonly number[]; resProfile?: Partial<Record<ElementV4, number>>;
  physRes?: number; rawLightRes?: number; huntersMarkTicks?: number; decrepifySlowTicks?: number;
};
type GambitTarget = CombatTarget & Pick<SpawnedUiEnemyV42, 'maxHp' | 'isBoss' | 'isElite' | 'isUber' | 'poisonDotTicks'> & { _staticCastCount?: number };
type PierceStats = {
  conviction_aura_lvl?: number; sanctuary_aura_lvl?: number; enemy_light_res_pierce?: number;
};
type HeroPierce = PierceStats & SkillStats & {
  v41_sunder_mask?: readonly (boolean | number)[]; sunderBadgeTag?: string; _syncedMainPierce?: number;
  pierce_by_elem?: Partial<Record<ElementV4, number>>; pierce_all_elem?: number; ks_blood_magic?: number;
};
type MercPierce = PierceStats & { aura?: string; enemyPhysResStrip?: number };

export function calcEnemyEffectiveLightRes(enemy: CombatTarget, heroStats: HeroPierce | null, mercStats: MercPierce | null, elemOverride: ElementV4 | 'tri_elem' | null = null, attackerWho: 'hero' | 'merc' = 'hero') {
  const prof = getActiveDamageProfile();
  const rp = enemy.resProfile || {};
  const elemIdxMap: Record<string, number> = { phys: 0, fire: 1, cold: 2, light: 3, poison: 4, magic: 5 };
  const readRawElem = (el: ElementV4) => {
    const idx = elemIdxMap[el];
    if (Array.isArray(enemy.resistances) && idx !== undefined && typeof enemy.resistances[idx] === 'number') {
      return enemy.resistances[idx];
    }
    return el === 'phys'
      ? (rp.phys ?? enemy.physRes ?? 25)
      : (el === 'magic' ? (rp.magic ?? 25) : (rp[el] ?? enemy.rawLightRes ?? 50));
  };
  let elem: ElementV4 = prof.elem;
  let rawBase = readRawElem(elem);
  if (elemOverride) {
    if (elemOverride === 'tri_elem') {
      let bestEl: ElementV4 = 'fire';
      let bestVal = readRawElem('fire');
      for (const cand of ['cold', 'light'] as const) {
        const cv = readRawElem(cand);
        if (cv < bestVal) { bestEl = cand; bestVal = cv; }
      }
      elem = bestEl;
      rawBase = bestVal;
    } else {
      elem = elemOverride;
      rawBase = readRawElem(elem);
    }
  } else if (prof.altElem) {
    const altRaw = readRawElem(prof.altElem);
    if (altRaw < rawBase) {
      elem = prof.altElem;
      rawBase = altRaw;
    }
  }

  const v41Mask = Array.isArray(heroStats?.v41_sunder_mask) ? heroStats.v41_sunder_mask : null;
  if (v41Mask) {
    const elemIdx = elemIdxMap[elem] ?? 3;
    const authorized = attackerWho !== 'merc' && Boolean(v41Mask[elemIdx]);
    const debuffStrip = (enemy.lowerResistTicks > 0 ? 32 : 0) + ((enemy.huntersMarkTicks || 0) > 0 ? 24 : 0);
    const isTri = elem === 'fire' || elem === 'cold' || elem === 'light';
    const pen = attackerWho === 'merc'
      ? 0
      : Math.max(0, Number(heroStats?.pierce_by_elem?.[elem] ?? 0)) + (isTri ? Math.max(0, Number(heroStats?.pierce_all_elem || 0)) : 0);
    const ovLbl = elemOverride ? ({ phys: '物抗', magic: '魔抗', fire: '火抗', cold: '冰抗', light: '电抗', poison: '毒抗' }[elem] || prof.shortRes) : prof.shortRes;
    const sunderTag = heroStats?.sunderBadgeTag || prof.sunderTag;
    if (rawBase >= 100 && !authorized) {
      return { res: 100, rawBase, elem, elemLabel: ovLbl, sunderTag, immune: true, sunderApplied: false, brokenByAura: false };
    }
    const effRes = effectiveMonsterResistanceV4(rawBase, authorized, debuffStrip + pen);
    return {
      res: Math.round(effRes * 100) / 100,
      rawBase,
      elem,
      elemLabel: ovLbl,
      sunderTag,
      immune: false,
      sunderApplied: rawBase >= 100 && authorized,
      brokenByAura: false,
    };
  }

  let baseRes = rawBase;
  let sunderApplied = false;
  const sunderCoverMap: Record<string, string[]> = {
    '破电免板': ['light'],
    '破冰免板': ['cold'],
    '破火免板': ['fire'],
    '破物免板': ['phys'],
    '破魔免板': ['magic'],
    '破冰风板': ['cold', 'fire', 'phys'],
    '破魔毒板': ['magic', 'poison'],
    '破魔冰板': ['magic', 'cold'],
    '破冰火板': ['cold', 'fire'],
    '破电火板': ['light', 'fire'],
    '破火物板': ['fire', 'phys'],
  };
  const coveredElems = sunderCoverMap[prof.sunderTag] || [prof.elem, prof.altElem].filter(Boolean);
  const sunderMatchesElem = !elemOverride || coveredElems.includes(elem) || elem === prof.elem || elem === prof.altElem;
  if (attackerWho !== 'merc' && Game.sunderEnabled && sunderMatchesElem && baseRes >= 100) {
    baseRes = 95;
    sunderApplied = true;
  }

  const sl = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null;
  const heroAura = heroStats?.conviction_aura_lvl ?? 0;
  const mercAura = mercStats?.conviction_aura_lvl ?? 0;
  const heroConvLvl = heroAura > 0 ? heroAura : 0;
  const mercConvLvl = mercAura > 0 && Game.combat.merc.hp > 0 ? mercAura : 0;
  const golemConvLvl = (sl && sl.ironGolem && (sl.ironGolem.convictionLvl || 0) > 0) ? sl.ironGolem.convictionLvl : 0;
  const effConvLvl = Math.max(heroConvLvl, mercConvLvl, golemConvLvl);

  const utilRanks = getPrimaryUtilitySkillRanks(heroStats);
  const markWeakpointStrip = (enemy.huntersMarkTicks || 0) > 0 ? Math.min(58, 28 + Math.round((utilRanks.r0 || 0) * 1.0)) : 0;
  let auraCurseSum = 0;
  if (elem === 'phys') {
    // 物理系吃随从战嚎/内视破甲 + 衰老(-50%物抗)/伤害加深诅咒/狩猎印记弱点破甲 + 青色忿怒庇护所破恶魔不死正物抗！
    const mercPhysStrip = (Game.combat.merc.hp > 0 && mercStats) ? (mercStats.enemyPhysResStrip || 0) : 0;
    const cursePhysStrip = Math.max(
      enemy.lowerResistTicks > 0 ? utilRanks.cursePhysPierce : 0,
      (enemy.decrepifySlowTicks || 0) > 0 ? 50 : 0,
      markWeakpointStrip
    );
    const sanctBypass = ((heroStats && (heroStats.sanctuary_aura_lvl || 0) > 0) || (mercStats && Game.combat.merc.hp > 0 && (mercStats.sanctuary_aura_lvl || 0) > 0)) && baseRes > 0 ? Math.min(baseRes, 45) : 0;
    auraCurseSum = mercPhysStrip + cursePhysStrip + sanctBypass;
  } else if (elem === 'magic') {
    auraCurseSum = Math.max(enemy.lowerResistTicks > 0 ? utilRanks.curseMagicPierce : 0, markWeakpointStrip);
  } else if (elem === 'poison') {
    // 遵循正统暗黑抗性法则：毒系抗性仅吃【降低抵抗 Lower Resist】诅咒与弱点标记，不吃信念（审判）光环
    auraCurseSum = Math.max(enemy.lowerResistTicks > 0 ? utilRanks.curseElemPierce : 0, markWeakpointStrip);
  } else {
    // 火/冰/电三系元素吃信念光环（含无限钢铁石魔！）+ 降低抵抗诅咒（或游侠内视感电印记，取高不叠乘同源破抗）
    const convPierce = effConvLvl > 0 ? Math.min(150, 25 + effConvLvl * 5) : 0;
    const lrPierce = Math.max(enemy.lowerResistTicks > 0 ? utilRanks.curseElemPierce : 0, markWeakpointStrip);
    auraCurseSum = convPierce + lrPierce;
  }

  let working = baseRes;
  let brokenByAura = false;
  if (baseRes >= 100) {
    working = baseRes - Math.floor(auraCurseSum / 5);
    if (working >= 100) {
      const ovLbl = elemOverride ? ({ phys: '物抗', magic: '魔抗', fire: '火抗', cold: '冰抗', light: '电抗', poison: '毒抗' }[elem] || prof.shortRes) : prof.shortRes;
      return { res: working, rawBase, elem, elemLabel: ovLbl, sunderTag: prof.sunderTag, immune: true, sunderApplied: false, brokenByAura: false };
    }
    brokenByAura = true;
  } else if (sunderApplied) {
    working = baseRes - Math.floor(auraCurseSum / 5);
  } else {
    working = baseRes - auraCurseSum;
  }

  // v85 修复 #2：严格区分【攻击者个人装备穿抗】与【全场共享光环/姿态破抗】——随从攻击绝不继承主角个人戒指/宝珠/副职穿抗！
  const a3StanceTeamPierce = (Game.combat.merc.hp > 0 && Game.mercType === 'act3_ironwolf' && mercStats && mercStats.aura === 'static_breach')
    ? 12
    : 0;
  let gearPierce = 0;
  if (attackerWho === 'merc') {
    const mercOwnGearPierce = Math.max(0, ((mercStats && mercStats.enemy_light_res_pierce) || 0) - ((Game.mercType === 'act3_ironwolf' && mercStats?.aura === 'static_breach') ? 18 : 0));
    const rawMercPierce = mercOwnGearPierce + (Game.mercType === 'act3_ironwolf' && mercStats?.aura === 'static_breach' ? 18 : 0);
    gearPierce = elem === 'phys' ? Math.round(rawMercPierce * 0.65) : rawMercPierce;
  } else {
    // Core-Sim v2 Six-Element Independent Personal Pierce (honors explicit caller overrides on `enemy_light_res_pierce`)
    const hasExplicitCallerOverride =
      heroStats &&
      typeof heroStats.enemy_light_res_pierce === 'number' &&
      typeof heroStats._syncedMainPierce === 'number' &&
      heroStats.enemy_light_res_pierce !== heroStats._syncedMainPierce;

    if (heroStats && heroStats.pierce_by_elem && !hasExplicitCallerOverride) {
      const elemSpecific = Math.max(0, heroStats.pierce_by_elem[elem] || 0);
      const isTri = elem === 'fire' || elem === 'cold' || elem === 'light';
      const triBonus = isTri ? Math.max(0, (heroStats.pierce_all_elem || 0) + a3StanceTeamPierce) : 0;
      gearPierce = elemSpecific + triBonus;
    } else {
      const fallbackRaw = ((heroStats && heroStats.enemy_light_res_pierce) || 0) + a3StanceTeamPierce;
      gearPierce = elem === 'phys' ? Math.round(fallbackRaw * 0.65) : fallbackRaw;
    }
  }
  // Only sunder sets resistance to 95; ordinary 96–99 resistance is preserved.
  working = Math.max(-75, working - gearPierce);
  const ovLblOk = elemOverride ? ({ phys: '物抗', magic: '魔抗', fire: '火抗', cold: '冰抗', light: '电抗', poison: '毒抗' }[elem] || prof.shortRes) : prof.shortRes;
  return { res: working, rawBase, elem, elemLabel: ovLblOk, sunderTag: prof.sunderTag, immune: false, sunderApplied, brokenByAura };
}

export function calcSkillMitigatedDamage(enemy: CombatTarget | null, rawDmg: number, heroStats: HeroPierce | null, mercStats: MercPierce | null, elemSpec: any = null, attackerWho: 'hero' | 'merc' = 'hero') {
  if (!enemy || enemy.hp <= 0 || !(rawDmg > 0)) {
    return { dmg: 0, immune: true, res: 100, elem: 'phys', sunderApplied: false };
  }
  let ri = null;
  if (Array.isArray(elemSpec) && elemSpec.length > 0) {
    for (const el of elemSpec) {
      const cand = calcEnemyEffectiveLightRes(enemy, heroStats, mercStats, el, attackerWho);
      if (!ri) ri = cand;
      else if (!cand.immune && (ri.immune || cand.res < ri.res)) ri = cand;
    }
  } else {
    ri = calcEnemyEffectiveLightRes(enemy, heroStats, mercStats, elemSpec || null, attackerWho);
  }
  if (!ri || ri.immune) {
    return { dmg: 0, immune: true, res: ri ? ri.res : 100, elem: ri ? ri.elem : 'phys', sunderApplied: false };
  }
  const finalDmg = Math.max(1, Math.floor(rawDmg * (1 - ri.res / 100)));
  return { dmg: finalDmg, immune: false, res: ri.res, elem: ri.elem, sunderApplied: Boolean(ri.sunderApplied) };
}


export function getActiveMasteryKey() {
  if (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) {
    const sl = ChronicleRuntime.getActiveSlot();
    if (sl && MASTERY_SKILL_KITS[sl.primaryMastery]) return sl.primaryMastery;
  }
  return 'storm_sorcery';
}


export function getActiveMasteryKit() {
  const mKey = getActiveMasteryKey();
  const baseKit = MASTERY_SKILL_KITS[mKey] || MASTERY_SKILL_KITS.storm_sorcery;
  const doc = getActiveDoctrineCode();
  const docSpec = MASTERY_DOCTRINES[mKey] && MASTERY_DOCTRINES[mKey][doc];
  const ov = doc === 'B' && docSpec?.overrideKit ? docSpec.overrideKit : null;
  const plug = getMasteryPluginV2(mKey);
  const v2Doc = plug?.doctrines?.[doc] || getPrimaryDoctrineV2(mKey, doc);
  if (v2Doc) {
    const mCode = v2Doc.masteryCodeV4 || `${doc}`;
    const isCaster = v2Doc.slots.aoe.speedDriver === 'fcr' && mCode !== '6A';
    const isTrap = mCode === '6A';
    const isBow = mCode === '7A';
    const isShape = mCode === '8B';
    const isPack = mCode === '2A' || mCode === '8C';
    const isMart = !isCaster;
    const fxSource = ov || baseKit;
    const activeSl = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0)))
      ? ChronicleRuntime.getActiveSlot()
      : null;
    const brProf = activeSl ? getActiveSlotBranchProfileV4(activeSl) : null;
    const mkSk = (baseSk: any, v4Slot: any, roleLabel: string, morphedName?: string) => {
      const dispName = morphedName || v4Slot.name;
      return {
      ...baseSk,
      id: v4Slot.id,
      name: dispName,
      role: roleLabel,
      mana: v4Slot.manaCost ?? baseSk?.mana ?? 4,
      cdTicks: v4Slot.cooldownTicks ?? 0,
      gambit: `${dispName}（${v4Slot.summary}）`,
      effectFn: (rk: number) => `${v4Slot.summary} · 当前投入加成 +${(Math.max(0, rk) * 6).toFixed(0)}%`,
      };
    };
    return {
      ...baseKit,
      kitTitle: brProf ? `${plug.name} · ${v2Doc.name}【${brProf.titleZh}】` : `${plug.name} · ${v2Doc.name}`,
      fxStyle: fxSource.fxStyle,
      fxColor: fxSource.fxColor,
      fxCore: fxSource.fxCore,
      isCaster,
      isMartial: isMart,
      isRangedBow: isBow,
      isNaturePack: isPack,
      isTrapRanged: isTrap,
      isShapeshift: isShape,
      isDualAoeRoute: mCode === '8A',
      doctrine: v2Doc.code,
      masteryCodeV4: mCode,
      skills: {
        curse_lr: mkSk(ov?.util0 || baseKit.skills.curse_lr, v2Doc.slots.ward, '战术技 [T]', brProf?.skillNames.T),
        static_field: mkSk(ov?.util1 || baseKit.skills.static_field, v2Doc.slots.core, '建势/攒能 [P]', brProf?.skillNames.P),
        chain_light: mkSk(ov?.aoe || baseKit.skills.chain_light, v2Doc.slots.aoe, '核心释放 [Q]', brProf?.skillNames.Q),
        light_bolt: mkSk(ov?.single || baseKit.skills.light_bolt, v2Doc.slots.single, '终极形态 [U]', brProf?.skillNames.U),
      },
    };
  }
  return Object.assign({ doctrine: 'A', isDualAoeRoute: Boolean(baseKit.isDualAoeRoute) }, baseKit);
}

type Gambit = { kind: string; enabled: boolean; label?: string };

export function getDynamicGambitLabel(g: Gambit) {
  if (!g) return '';
  const sl = (typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0))) ? ChronicleRuntime.getActiveSlot() : null;
  if (g.kind === 'self_heal') return `${sl ? sl.heroName : '先驱'}濒危秒喝腰带大紫/超红药水`;
  if (g.kind === 'merc_heal') return `${getActiveMercSpec().shortTab}残血自动喂药 (Shift+药水)`;
  const kit = getActiveMasteryKit();
  if (kit.skills[g.kind] && kit.skills[g.kind].gambit) {
    return kit.skills[g.kind].gambit;
  }
  return g.label;
}

export function calcMasteryActionFrames(skillKind: string, heroStats: {
  faster_cast_rate?: number; increased_attack_speed?: number; fanaticism_active?: boolean;
  fanaticism_aura_lvl?: number; v41_deploy_speed_pct?: number; cannot_be_frozen?: number;
}, ignoreTempCombatDebuffs = false) {
  const mKey = getActiveMasteryKey();
  const activeKit = getActiveMasteryKit();
  const fcr = heroStats.faster_cast_rate || 0;
  const ias = heroStats.increased_attack_speed || 0;
  let frames = 12;

  const hasFanat = Boolean(heroStats.fanaticism_active || (heroStats.fanaticism_aura_lvl || 0) > 0);
  if (mKey === 'valkyrie_ranger') {
    // v72 双曲线 EIAS 弓标档位（11F → 6F 神域极速档：88级起步装约 9F/8F，140%IAS 达 7F，信心狂热+全身满速宝珠/腐化冲击 6F 巅峰！）
    const bowScore = calcBowSpeedScore(ias, fcr, hasFanat);
    if (bowScore >= 96) frames = 6;
    else if (bowScore >= 72) frames = 7;
    else if (bowScore >= 52) frames = 8;
    else if (bowScore >= 33) frames = 9;
    else if (bowScore >= 16) frames = 10;
    else frames = 11;
  } else if (mKey === 'zealot_penitent' || mKey === 'shadow_assassin' || activeKit.isMartial) {
    // v72 双曲线 EIAS 武技/哨卫档位（12F → 6F 神域极速档：起步装约 9F，~86%IAS 进 8F，~150%IAS 进 7F，狂热灵气+瓦尔满速冲击 6F！）
    const effIas = activeKit.isTrapRanged ? ias + Math.max(0, Number(heroStats.v41_deploy_speed_pct || 0)) : ias;
    const effScore = calcMartialSpeedScore(effIas, fcr, Boolean(activeKit.isTrapRanged), hasFanat);
    if (effScore >= 98) frames = 6;
    else if (effScore >= 75) frames = 7;
    else if (effScore >= 55) frames = 8;
    else if (effScore >= 37) frames = 9;
    else if (effScore >= 21) frames = 10;
    else if (effScore >= 10) frames = 11;
    else frames = 12;
  } else if (mKey === 'primal_druid') {
    // 德鲁伊路线A（极地风暴人形态）FCR 档位 (99% 9F -> 163% 8F -> ★225% 7F 万兽天灾神域档)
    if (fcr >= 225) frames = 7;
    else if (fcr >= 163) frames = 8;
    else if (fcr >= 99) frames = 9;
    else if (fcr >= 68) frames = 10;
    else if (fcr >= 46) frames = 11;
    else if (fcr >= 20) frames = 12;
    else frames = 13;
  } else if (mKey === 'holy_crusader') {
    // 圣骑士路线A（撒卡兰姆祝锤+天堂之拳）FCR 档位 (75% 10F -> 125% 9F -> ★185% 8F 撒卡兰姆神域档)
    if (fcr >= 185) frames = 8;
    else if (fcr >= 125) frames = 9;
    else if (fcr >= 75) frames = 10;
    else if (fcr >= 48) frames = 11;
    else if (fcr >= 30) frames = 12;
    else if (fcr >= 18) frames = 13;
    else if (fcr >= 9) frames = 14;
    else frames = 15;
  } else {
    // 女巫路线A（电弧风暴使）走闪电独立 117/194% FCR 档位；路线B（凛冬陨火使）走冰火标准 63/105/200% FCR 档位！
    const isLight = mKey === 'storm_sorcery' && (activeKit.doctrine !== 'B') && (skillKind === 'chain_light' || skillKind === 'light_bolt');
    frames = calcSorcCastFrames(fcr, isLight);
  }

  // 司辰秘术师 A/B 差异化炉温帧率机制：路线A恒温 [58..88] 常驻直减 2 帧(最低7帧)；路线B高热沸腾 (>=75) 蓄爆加速 1 帧！
  if (mKey === 'horadric_arcanist' && typeof ChronicleRuntime !== 'undefined') {
    if (activeKit.doctrine === 'B') {
      if (ChronicleRuntime.arcaneHeat >= 75) frames = Math.max(8, frames - 1);
    } else if (ChronicleRuntime.arcaneHeat >= 58 && ChronicleRuntime.arcaneHeat <= 88) {
      frames = Math.max(7, frames - 2);
    }
  }
  if (!ignoreTempCombatDebuffs) {
    const hasFieldSlowImmunity = Boolean(Game.combat && ((Game.combat.shadowFadeTicks || 0) > 0 || (Game.combat.consecrationTicks || 0) > 0));
    // 古修会正统冰冻迟缓：未穿戴无法冰冻且未处于刺客【影散】/圣堂【奉献圣地】存续期间时，动作总帧数恶化 +35%
    if (!hasFieldSlowImmunity && (heroStats.cannot_be_frozen || 0) <= 0 && Game.combat && (Game.combat.heroChillTicks || 0) > 0) {
      frames = Math.ceil(frames * 1.35);
    }
    // 敌方【衰老 Decrepify】死灵诅咒：动作帧率恶化 +26%（刺客【影散】与圣堂【奉献圣地】存续期间均完全免疫衰老攻速迟缓！）
    if (!hasFieldSlowImmunity && Game.combat && Game.combat.heroCurses && (Game.combat.heroCurses.decrepify || 0) > 0) {
      frames = Math.ceil(frames * 1.26);
    }
  }
  return frames;
}

export function validateHeroSkillCastEligibility(
  skillKind: string,
  aliveEnemiesArg?: any[],
  heroStatsArg?: any,
  mercStatsArg?: any
): { ok: boolean; reason?: string; shortPop?: string; sk?: any } {
  const c = Game.combat;
  if (!c || !c.hero) return { ok: false, reason: '未在战斗中', shortPop: '未在战斗!' };
  const mKey = getActiveMasteryKey();
  const kit = getActiveMasteryKit();
  const sk = kit?.skills?.[skillKind];
  if (!sk) return { ok: false, reason: '无效技能', shortPop: '无效技能!' };
  const wepReqChk = checkMasteryWeaponRequirement(mKey, kit.doctrine || 'A', skillKind, Game.equipped?.weapon || null);
  if (!wepReqChk.ok) {
    return { ok: false, reason: wepReqChk.reason, shortPop: wepReqChk.shortPop || '武器不符!' };
  }
  const heroStats = heroStatsArg || getHeroAggregatedStats();
  const mercStats = mercStatsArg || getMercAggregatedStats();
  const cr = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime : null;
  const hasBloodMagic = Boolean(heroStats && (heroStats.ks_blood_magic || 0) > 0);
  if (!hasBloodMagic && (c.hero.mana || 0) < (sk.mana || 0)) {
    return { ok: false, reason: '法力不足', shortPop: '法力不足!' };
  }
  const alive = Array.isArray(aliveEnemiesArg)
    ? aliveEnemiesArg
    : (Array.isArray(c.enemies) ? c.enemies.filter((e: any) => e && e.hp > 0) : []);
  const primary = alive[0] || null;
  const presetMode = getActiveGambitPresetId();
  const gStaticRule = Array.isArray(Game.gambits) ? Game.gambits.find((x: any) => x && x.kind === 'static_field') : null;
  const effStaticTh = getGambitThresholdMeta(gStaticRule || { kind: 'static_field' }, mKey, kit.doctrine, presetMode).effectiveVal;

  if (skillKind === 'curse_lr') {
    const heroCursedNow = Boolean(
      (c.heroCurses && (c.heroCurses.amplify > 0 || c.heroCurses.decrepify > 0 || c.heroCurses.lower_resist > 0 || c.heroCurses.blood_mana > 0)) ||
      (typeof Stage7Runtime !== 'undefined' && (Stage7Runtime.heroAmplifyTicks || 0) > 0)
    );
    if (mKey === 'shadow_assassin' && kit.doctrine !== 'B' && (c.sentryDeployCd || 0) > 0 && !heroCursedNow && (c.shadowFadeTicks || 0) > 30) {
      return { ok: false, reason: '哨卫布设冷却中', shortPop: '布塔冷却中!' };
    }
  } else if (skillKind === 'static_field') {
    if (mKey === 'storm_sorcery') {
      if ((c.staticFieldCd || 0) > 0) return { ok: false, reason: '静电立场冷却中', shortPop: '静电冷却中!' };
    } else if (mKey === 'necrotic_artifice') {
      if ((c.necroMiasmaCd || 0) > 0) return { ok: false, reason: '剧毒瘴气冷却中', shortPop: '瘴气冷却中!' };
    } else if (mKey === 'horadric_arcanist') {
      if ((c.arcanistVentCd || 0) > 0) return { ok: false, reason: '秘术泄压冷却中', shortPop: '泄压冷却中!' };
      const minManualHeat = kit.doctrine === 'B' ? Math.min(65, effStaticTh || 65) : Math.min(58, effStaticTh || 58);
      if ((cr?.arcaneHeat || 0) < minManualHeat) return { ok: false, reason: '奥术炉温不足', shortPop: '炉温不足!' };
    } else if (mKey === 'zealot_penitent') {
      const resInfo = primary ? calcEnemyEffectiveLightRes(primary, heroStats, mercStats) : { immune: false };
      const minRage = resInfo.immune ? 28 : Math.min(55, Math.max(28, effStaticTh || 55));
      if ((c.penitentRage || 0) < minRage) return { ok: false, reason: '狂怒值不足', shortPop: '怒气不足!' };
    } else if (mKey === 'holy_crusader') {
      if ((c.consecrationCd || 0) > 0) return { ok: false, reason: '奉献圣地冷却中', shortPop: '奉献冷却中!' };
    } else if (mKey === 'shadow_assassin') {
      const reqChg = Math.max(1, Math.min(3, effStaticTh || (presetMode === 'speed' ? 2 : 3)));
      if (kit.doctrine === 'B') {
        if ((cr?.martialCharges || 0) < reqChg) return { ok: false, reason: '武学聚气球不足', shortPop: '聚气球不足!' };
      } else {
        if ((cr?.activeSentries || 0) < 1 || (cr?.trapOverloadCharges || 0) < reqChg) {
          return { ok: false, reason: '哨卫或超载层数不足', shortPop: '超载层不足!' };
        }
      }
    } else if (mKey === 'valkyrie_ranger') {
      if ((c.arrowRainCd || 0) > 0) return { ok: false, reason: '箭雨电网冷却中', shortPop: '箭雨冷却中!' };
    } else if (mKey === 'primal_druid') {
      if ((c.packStampedeCd || 0) > 0) return { ok: false, reason: '万兽统帅冷却中', shortPop: '统帅冷却中!' };
    }
  } else if (skillKind === 'light_bolt') {
    if (kit.isDualAoeRoute && sk.isTacticalAoe && (c.dualAoeTacticalCd || 0) > 0) {
      return { ok: false, reason: '战术范围技冷却中', shortPop: '技能冷却中!' };
    }
  }
  return { ok: true, sk };
}

export function pickHeroSkillFromGambit(aliveEnemies: GambitTarget[], heroStats: HeroPierce | null, mercStats: MercPierce | null) {
  const primary = aliveEnemies[0];
  const resInfo = calcEnemyEffectiveLightRes(primary, heroStats, mercStats);
  const mKey = getActiveMasteryKey();
  const kit = getActiveMasteryKit();
  const c = Game.combat;
  const cr = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime : null;
  const hasBloodMagic = Boolean(heroStats && (heroStats.ks_blood_magic || 0) > 0);
  const canPayMana = (cost: number) => hasBloodMagic || c.hero.mana >= (cost || 0);

  // v68+v88 主动战术瞬发指令队列优先消费（严格校验 8 帧防连点间隔、技能独立冷却与怒气/聚气/炉温资源！）
  if (c && c.queuedManualSkill) {
    const manualKind = c.queuedManualSkill;
    c.queuedManualSkill = null;
    const sinceLastManualCast = (c.tick || 0) - (c.lastManualCastTick ?? -99);
    if (sinceLastManualCast >= 8) {
      const elig = validateHeroSkillCastEligibility(manualKind, aliveEnemies, heroStats, mercStats);
      if (elig.ok && elig.sk) {
        c.lastManualCastTick = c.tick || 0;
        return { kind: manualKind, name: elig.sk.name, mana: elig.sk.mana, isManualCast: true };
      } else if (typeof StageBridge !== 'undefined') {
        StageBridge.pops.push({ text: elig.shortPop || '未满足条件!', x: StageBridge.liveHeroPos?.x || 2.2, lane: 1, color: '#60a5fa', ttl: 18 });
      }
    }
  }

  const presetMode = getActiveGambitPresetId();
  const refreshPad = presetMode === 'survival' ? 60 : 0;

  for (const g of Game.gambits) {
    if (!g.enabled) continue;
    const sk = kit.skills[g.kind];
    if (!sk || !canPayMana(sk.mana)) continue;
    if (!checkMasteryWeaponRequirement(mKey, kit.doctrine || 'A', g.kind, Game.equipped?.weapon || null).ok) continue;

    const isBossOrUber = Boolean(primary.isBoss || primary.isUber);
    const isToughWave = Boolean(isBossOrUber || primary.isElite);
    const sinceLastSetup = (c.tick || 0) - (c.lastCurseLrTick || -99);

    const heroCursedNow = Boolean(
      (c.heroCurses && (c.heroCurses.amplify > 0 || c.heroCurses.decrepify > 0 || c.heroCurses.lower_resist > 0 || c.heroCurses.blood_mana > 0)) ||
      (typeof Stage7Runtime !== 'undefined' && (Stage7Runtime.heroAmplifyTicks || 0) > 0)
    );

    if (g.kind === 'curse_lr') {
      const urgentCleanse = heroCursedNow && sinceLastSetup >= 75 && (
        mKey === 'shadow_assassin' || mKey === 'zealot_penitent' || (mKey === 'primal_druid' && kit.doctrine === 'B')
      );
      const brokenShieldFloor = presetMode === 'survival' ? Math.round((c.hero.maxHp || 400) * 0.08) : 0;
      const hadPriorSetupCast = typeof c.lastCurseLrTick === 'number' && c.lastCurseLrTick >= 0 && (c.tick || 0) >= c.lastCurseLrTick && ((c.tick || 0) - c.lastCurseLrTick) >= 100;
      const shieldDepletedRefresh = hadPriorSetupCast && (c.hero.absorbShield || 0) <= brokenShieldFloor && (
        mKey === 'primal_druid' || mKey === 'storm_sorcery' || mKey === 'horadric_arcanist' || mKey === 'zealot_penitent' || mKey === 'shadow_assassin'
      );
      const needTrapSentryOrFadeInSpeed = mKey === 'shadow_assassin' && kit.doctrine !== 'B' && (
        (cr?.activeSentries || 0) < 2 ||
        ((c.shadowFadeTicks || 0) <= 0 && (c.sentryDeployCd || 0) <= 0) ||
        ((cr?.activeSentries || 0) < 5 && (c.sentryDeployCd || 0) <= 0 && (isToughWave || aliveEnemies.length >= 3))
      );
      // v88 修复 B1 & B5：速刷模式(speed)仅跳过普通低危小怪起手，迎战精英/首领、免疫怪、受诅咒需净化或陷阱起塔/续影散时正常施放！
      const skipMinorBuffInSpeed = !urgentCleanse && !needTrapSentryOrFadeInSpeed && presetMode === 'speed' && !isToughWave && !resInfo.immune;
      if (skipMinorBuffInSpeed) continue;

      let shouldTrigger0 = false;
      if (mKey === 'storm_sorcery') {
        shouldTrigger0 = (c.stormShieldTicks || 0) <= refreshPad || shieldDepletedRefresh;
      } else if (mKey === 'necrotic_artifice') {
        shouldTrigger0 = primary.lowerResistTicks <= refreshPad && (presetMode === 'survival' || isToughWave || resInfo.immune || resInfo.res >= 40);
      } else if (mKey === 'horadric_arcanist') {
        shouldTrigger0 = (kit.doctrine === 'B')
          ? ((c.gravityWardTicks || 0) <= refreshPad || shieldDepletedRefresh)
          : ((c.timeDilationTicks || 0) <= refreshPad || shieldDepletedRefresh);
      } else if (mKey === 'zealot_penitent') {
        shouldTrigger0 = (c.battleCryBuffTicks || 0) <= refreshPad || urgentCleanse || shieldDepletedRefresh;
      } else if (mKey === 'holy_crusader') {
        shouldTrigger0 = (c.holyShieldBuffTicks || 0) <= refreshPad;
      } else if (mKey === 'shadow_assassin') {
        if (kit.doctrine === 'B') {
          shouldTrigger0 = ((c.shadowFadeTicks || 0) <= refreshPad) || urgentCleanse || shieldDepletedRefresh;
        } else {
          const curSentries = cr ? (cr.activeSentries || 0) : 0;
          const fadeExpired = (c.shadowFadeTicks || 0) <= refreshPad && (c.sentryDeployCd || 0) <= 0;
          shouldTrigger0 = curSentries < 2 || urgentCleanse || fadeExpired || (shieldDepletedRefresh && (c.sentryDeployCd || 0) <= 0) || (curSentries < 5 && (c.sentryDeployCd || 0) <= 0 && (isToughWave || aliveEnemies.length >= 3));
        }
      } else if (mKey === 'valkyrie_ranger') {
        shouldTrigger0 = (primary.huntersMarkTicks || 0) <= refreshPad && (presetMode === 'survival' || isToughWave || resInfo.immune || resInfo.res >= 45);
      } else if (mKey === 'primal_druid') {
        shouldTrigger0 = (kit.doctrine === 'B')
          ? ((c.feralRageTicks || 0) <= refreshPad || urgentCleanse || shieldDepletedRefresh)
          : ((c.hurricaneArmorTicks || 0) <= refreshPad || shieldDepletedRefresh);
      }
      if (shouldTrigger0) return { kind: 'curse_lr', name: sk.name, mana: sk.mana };
    } else if (g.kind === 'static_field') {
      let shouldTrigger1 = false;
      const effStaticTh = getGambitThresholdMeta(g, mKey, kit.doctrine, presetMode).effectiveVal;
      if (mKey === 'storm_sorcery') {
        const utilRanksNow = getPrimaryUtilitySkillRanks(heroStats);
        const effStaticFloor = primary.isUber ? Math.max(0.65, utilRanksNow.staticFloorRatio) : utilRanksNow.staticFloorRatio;
        const hpRatio = primary.hp / Math.max(1, primary.maxHp);
        const usedStatic = primary._staticCastCount || 0;
        const lightCheck = calcEnemyEffectiveLightRes(primary, heroStats, mercStats, 'light');
        if (!lightCheck.immune && (c.staticFieldCd || 0) <= 0 && hpRatio > effStaticFloor + 0.08 && hpRatio * 100 >= effStaticTh) {
          if (kit.doctrine === 'B') {
            shouldTrigger1 = isBossOrUber && usedStatic < 1;
          } else {
            shouldTrigger1 = (isBossOrUber && usedStatic < 2) || (primary.isElite && usedStatic < 1);
          }
        }
      } else if (mKey === 'necrotic_artifice') {
        const needPoison = (primary.poisonDotTicks || 0) <= (presetMode === 'survival' ? 40 : 12) && (isToughWave || aliveEnemies.length >= 2);
        const needBoneArmor = presetMode === 'survival' && (c.hero.absorbShield || 0) <= 35 && (c.necroMiasmaCd || 0) <= 0;
        shouldTrigger1 = (needPoison && (c.necroMiasmaCd || 0) <= 0) || needBoneArmor;
      } else if (mKey === 'horadric_arcanist') {
        shouldTrigger1 = Boolean(cr && (c.arcanistVentCd || 0) <= 0 && (cr.arcaneHeat || 0) >= effStaticTh);
      } else if (mKey === 'zealot_penitent') {
        const rage = c.penitentRage || 0;
        const crowdHoldAoe = aliveEnemies.length >= 3 && !isToughWave && !resInfo.immune && rage < Math.max(88, effStaticTh);
        shouldTrigger1 = !crowdHoldAoe && (rage >= effStaticTh || (resInfo.immune && rage >= 28));
      } else if (mKey === 'holy_crusader') {
        const healLine = effStaticTh / 100;
        const allyHurt = c.hero.hp <= c.hero.maxHp * healLine || (c.merc.hp > 0 && c.merc.hp <= c.merc.maxHp * healLine);
        if ((c.consecrationCd || 0) <= 0 && (heroCursedNow || sinceLastSetup >= 12)) {
          shouldTrigger1 = heroCursedNow || allyHurt || ((c.consecrationTicks || 0) <= refreshPad && (isToughWave || aliveEnemies.length >= 3));
        }
      } else if (mKey === 'shadow_assassin') {
        const reqChg = effStaticTh;
        if (cr) {
          if (kit.doctrine === 'B') {
            shouldTrigger1 = (cr.martialCharges || 0) >= reqChg;
          } else if ((cr.trapOverloadCharges || 0) >= reqChg && (cr.activeSentries || 0) >= 2) {
            const hasVulnerableBlastTarget = aliveEnemies.some(em =>
              !calcEnemyEffectiveLightRes(em, heroStats, mercStats, 'fire').immune ||
              !calcEnemyEffectiveLightRes(em, heroStats, mercStats).immune
            );
            shouldTrigger1 = hasVulnerableBlastTarget || Boolean(cr.getActiveSlot?.()?.secondaryMastery);
          }
        }
      } else if (mKey === 'valkyrie_ranger') {
        shouldTrigger1 = (c.arrowRainTicks || 0) <= 0 && (c.arrowRainCd || 0) <= 0 && sinceLastSetup >= 12 && (isToughWave || aliveEnemies.length >= 3);
      } else if (mKey === 'primal_druid') {
        shouldTrigger1 = (c.packStampedeCd || 0) <= 0 && sinceLastSetup >= 12 && (isToughWave || aliveEnemies.length >= 3);
      }
      if (shouldTrigger1) return { kind: 'static_field', name: sk.name, mana: sk.mana };
    } else if (g.kind === 'chain_light') {
      if (kit.isDualAoeRoute) {
        const tacSk = kit.skills.light_bolt;
        const tacGambitOn = Game.gambits.some((x: Gambit) => x.kind === 'light_bolt' && x.enabled);
        if (tacSk && tacSk.isTacticalAoe && tacGambitOn && (c.dualAoeTacticalCd || 0) <= 0 && canPayMana(tacSk.mana)) {
          return { kind: 'light_bolt', name: tacSk.name, mana: tacSk.mana, isBasicFallback: false };
        }
        if (canPayMana(sk.mana)) {
          return { kind: 'chain_light', name: sk.name, mana: sk.mana, isBasicFallback: false };
        }
      } else {
        // v88 修复 B1：激进速刷模式 (threshold <= 1) 面对孤立单首领/魔神时自动让位给已启用的单点融王主攻技 (light_bolt)
        const loneBossPreferSingle = aliveEnemies.length === 1 && isBossOrUber && (g.threshold || 1) <= 1 &&
          Game.gambits.some((x: Gambit) => x.kind === 'light_bolt' && x.enabled) &&
          Boolean(kit.skills.light_bolt && canPayMana(kit.skills.light_bolt.mana));
        if (loneBossPreferSingle) {
          continue;
        }
        const necroHasCorpse = mKey === 'necrotic_artifice' && cr && (cr.corpsesOnStage || 0) >= 1;
        if ((aliveEnemies.length >= g.threshold || necroHasCorpse) && canPayMana(sk.mana)) {
          return { kind: 'chain_light', name: sk.name, mana: sk.mana, isBasicFallback: false };
        }
      }
    } else if (g.kind === 'light_bolt') {
      if (kit.isDualAoeRoute && sk.isTacticalAoe && (c.dualAoeTacticalCd || 0) > 0) {
        // v88 修复 B6：若玩家在战术序列中禁用了高频范围主攻 (chain_light)，冷却窗口期绝不强行越权施放被禁用技能！
        const mainAoeGambitOn = Game.gambits.some((x: Gambit) => x.kind === 'chain_light' && x.enabled);
        const mainAoe = kit.skills.chain_light;
        if (mainAoeGambitOn && mainAoe && canPayMana(mainAoe.mana)) {
          return { kind: 'chain_light', name: mainAoe.name, mana: mainAoe.mana, isBasicFallback: false };
        }
        continue;
      }
      return { kind: 'light_bolt', name: sk.name, mana: sk.mana, isBasicFallback: false };
    }
  }
  const fbWepChk = checkMasteryWeaponRequirement(mKey, kit.doctrine || 'A', 'light_bolt', Game.equipped?.weapon || null);
  if (!fbWepChk.ok) {
    return { kind: 'unarmed_strike', name: `徒手搏击 (需${fbWepChk.reqLabel})`, mana: 0, isBasicFallback: true };
  }
  const fb = kit.skills.light_bolt;
  return { kind: 'light_bolt', name: fb.fallback || fb.name, mana: 0, isBasicFallback: true };
}

export function calcHeroLevelDamageScale(lvl: number) {
  const clamped = Math.max(1, Math.min(99, lvl || 1));
  return 0.16 + 0.84 * Math.pow(clamped / 85, 1.15);
}


// =========================================================================
// v69 角色面板清晰度重塑与关键档位阶梯探测器 (computeHeroBreakpointLadder)
// =========================================================================
export function computeHeroBreakpointLadder(heroStatsArg = null, slotArg = null) {
  const st = heroStatsArg || getHeroAggregatedStats();
  const hasCr = typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0));
  const sl = slotArg || (hasCr ? ChronicleRuntime.getActiveSlot() : null);
  const mKey = sl ? sl.primaryMastery : getActiveMasteryKey();
  const kit = getActiveMasteryKit();
  const isIasPrimary = Boolean(mKey === 'valkyrie_ranger' || mKey === 'zealot_penitent' || mKey === 'shadow_assassin' || kit.isMartial);

  const curFcr = Math.max(0, Math.round(st.faster_cast_rate || 0));
  const curIas = Math.max(0, Math.round(st.increased_attack_speed || 0));
  const curFhr = Math.max(0, Math.round(st.faster_hit_recovery || 0));
  const curMf = Math.max(0, Math.round(st.magic_find || 0));
  const curDr = Math.max(0, Math.min(50, Math.round(st.damage_reduced_pct || 0)));

  const evalActionAtPrimaryAxis = (val: number) => {
    const mock = { ...st };
    if (isIasPrimary) mock.increased_attack_speed = val;
    else mock.faster_cast_rate = val;
    return calcMasteryActionFrames('chain_light', mock, true);
  };

  const primaryVal = isIasPrimary ? curIas : curFcr;
  const actionBp = probeNextBp(primaryVal, evalActionAtPrimaryAxis);
  let prevPrimaryTh = 0;
  for (let v = primaryVal; v >= 0; v--) {
    if (evalActionAtPrimaryAxis(v) > actionBp.curF) { prevPrimaryTh = v + 1; break; }
  }
  const primaryPct = actionBp.nextVal === null
    ? 100
    : Math.max(6, Math.min(99, Math.round(((primaryVal - prevPrimaryTh) / Math.max(1, actionBp.nextVal - prevPrimaryTh)) * 100)));

  const fhrBp = probeNextBp(curFhr, calcSorcFhrFrames);
  let prevFhrTh = 0;
  for (let v = curFhr; v >= 0; v--) {
    if (calcSorcFhrFrames(v) > fhrBp.curF) { prevFhrTh = v + 1; break; }
  }
  const fhrPct = fhrBp.nextVal === null
    ? 100
    : Math.max(6, Math.min(99, Math.round(((curFhr - prevFhrTh) / Math.max(1, fhrBp.nextVal - prevFhrTh)) * 100)));

  // MF 黄金边际档位: 0 -> 100 -> 200 -> 300 -> 400
  const mfMilestones = [100, 200, 300, 400];
  const nextMf = mfMilestones.find(m => m > curMf) || null;
  const prevMf = [...mfMilestones].reverse().find(m => m <= curMf) || 0;
  const mfTierIdx = mfMilestones.filter(m => curMf >= m).length;
  const mfPct = nextMf === null ? 100 : Math.max(5, Math.min(99, Math.round(((curMf - prevMf) / Math.max(1, nextMf - prevMf)) * 100)));

  // 抗性上限与地狱深渊溢出储备计算
  const resCapL = st.max_lightning_resist_cap || 75;
  const resCapF = st.max_fire_resist_cap || 75;
  const resCapC = st.max_cold_resist_cap || 75;
  const resCapP = st.max_poison_resist_cap || 75;
  const allResCapped = (st.lightning_resist >= resCapL) && (st.fire_resist >= resCapF) && (st.cold_resist >= resCapC) && (st.poison_resist >= resCapP);

  const hasShield = Boolean(st.v41_has_block_shield) || isRealBlockShieldEquipped();
  const hasV41Parry = Number(st.v41_weapon_parry_pct || 0) > 0;
  const defAvoidLabel = hasShield
    ? '圣盾格挡率'
    : (st.weapon_block_pct ? (st.dual_wield_mode === 'dual_claw' ? '十字双爪格挡' : (hasV41Parry ? '武器交锋招架' : '双刃武器招架')) : '身法闪避率');
  const defAvoidVal = hasShield ? (st.shield_block_pct || 0) : (st.weapon_block_pct || st.dex_dodge_pct || 0);
  const defAvoidCap = hasShield
    ? 75
    : (st.weapon_block_pct ? (st.dual_wield_mode === 'dual_claw' ? 56 : (hasV41Parry ? 50 : (st.dual_wield_mode === 'dual_xbow' ? 36 : 38))) : (st.v41_active_mastery_id || Number(st.v41_dodge_pct || 0) > 22 ? 60 : 22));

  // 综合战力阶级评定
  let powerScore = (sl ? (sl.level || 1) : 1) * 1.1
    + (15 - actionBp.curF) * 14
    + (10 - Math.min(10, fhrBp.curF)) * 6
    + curDr * 1.2
    + (allResCapped ? 28 : 0)
    + (st.monarch_156_unlocked ? 12 : 0)
    + (st.dex_136_unlocked ? 12 : 0)
    + (st.ene_120_unlocked ? 12 : 0);
  const powerRank = powerScore >= 210
    ? { title: '👑 绝望深渊神选', cls: 'bg-cyan-950/90 border-cyan-400 text-cyan-200' }
    : (powerScore >= 155
      ? { title: '🔥 地狱猎魔宗师', cls: 'bg-amber-950/90 border-amber-400 text-amber-200' }
      : (powerScore >= 95
        ? { title: '⚔ 噩梦破阵先锋', cls: 'bg-purple-950/85 border-purple-400/80 text-purple-200' }
        : { title: '🛡 营地拓荒新锐', cls: 'bg-stone-900 border-stone-600 text-stone-300' }));

  return {
    isIasPrimary,
    primaryAxisLabel: isIasPrimary ? 'IAS 攻击极速档' : 'FCR 施法极速档',
    primaryAxisShort: isIasPrimary ? 'IAS' : 'FCR',
    primaryVal,
    actionFrames: actionBp.curF,
    attacksPerSec: Number((25 / Math.max(1, actionBp.curF)).toFixed(2)),
    nextPrimaryVal: actionBp.nextVal,
    diffPrimaryVal: actionBp.diff,
    primaryPct,
    curFcr,
    curIas,
    curFhr,
    fhrFrames: fhrBp.curF,
    nextFhrVal: fhrBp.nextVal,
    diffFhrVal: fhrBp.diff,
    fhrPct,
    curMf,
    effUniqMf: calcEffectiveUniqueMf(curMf),
    mfTierIdx,
    nextMf,
    diffMf: nextMf ? (nextMf - curMf) : null,
    mfPct,
    curDr,
    drMaxed: curDr >= 50,
    defAvoidLabel,
    defAvoidVal,
    defAvoidCap,
    defAvoidMaxed: defAvoidVal >= defAvoidCap,
    res: {
      light: { val: st.lightning_resist, cap: resCapL, over: Math.max(0, (st.uncapped_lightning_resist ?? st.lightning_resist) - resCapL) },
      fire:  { val: st.fire_resist,      cap: resCapF, over: Math.max(0, (st.uncapped_fire_resist ?? st.fire_resist) - resCapF) },
      cold:  { val: st.cold_resist,      cap: resCapC, over: Math.max(0, (st.uncapped_cold_resist ?? st.cold_resist) - resCapC) },
      pois:  { val: st.poison_resist,    cap: resCapP, over: Math.max(0, (st.uncapped_poison_resist ?? st.poison_resist) - resCapP) }
    },
    allResCapped,
    str156: Boolean(st.monarch_156_unlocked),
    dex136: Boolean(st.dex_136_unlocked),
    ene120: Boolean(st.ene_120_unlocked),
    secAwakened: Boolean(st.keystone_awakened),
    secManifested: Boolean(st.sec_manifested),
    powerRank
  };
}
