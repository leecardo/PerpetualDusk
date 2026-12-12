/**
 * Item Rolling, Runeword Inscription, Jewel Carving, 3-Tier Base Upgrade &
 * v62 One-Click Higher-iLvl Bag Auto-Equip Engine (`src/core-sim/items/itemFactory.ts`).
 * 100% Zero-DOM Pure TypeScript.
 */
import {
  BASES, RUNES, RUNE_MAP, RUNEWORDS, UNIQUES, SET_ITEMS, AFFIX_POOL,
  HORADRIC_JEWELS, JEWEL_MAP, CLAW_BASE_IDS, WARRIOR_DUAL_WIELD_BASE_IDS, HAND_XBOW_BASE_IDS, PELT_OR_HELM_SUBTYPES,
  BASE_CLASS_RESTRICTIONS, BASE_TIER_UPGRADE_CHAIN, ELITE_BASE_UPGRADE_MAP,
  rollProceduralRareJewel, rollVariableHoradricJewel, isItemBowQuiverOnly, isItemQuiverOffhand, isItemTwoHandedNoOffhand, checkWeaponOffhandPairCompat, matchesRunewordBase
} from '../data';
import { Game } from '../state';
import {
  SoundFx, StageBridge, showToast, pushLog, renderAll,
  refreshAutoEquipButtonsUI, getUiHooks
} from '../ports';
import { randInt, uid, calcAlvl } from '../formulas/animBreakpoints';
import {
  checkCanEquipToTarget, returnReplacedGearToSafeContainer,
  syncLiveVitalsToAggregatedCaps, getActiveMasteryKey, getActiveMasteryKit, getActiveDamageProfile, getItemAllowedClasses, getGrailBonuses
} from '../formulas/statsAndPierce';
import { findItemAnywhere } from './craftingAndCube';
import { ChronicleRuntime } from '../combat/chronicleKernel';

export function isT0DropItem(item: any, base?: any): boolean {
  if (!item) return false;
  const b = base || BASES[item.baseId];
  if ((item.legendaryPotential || 0) >= 2) return true;
  if (item.isPerfectRoll) return true;
  if (item.quality === 'unique') {
    const uDef = UNIQUES.find((u: any) => u.id === item.uniqueId);
    if (uDef && (uDef.qlvl || 0) >= 81) return true;
  }
  if (item.quality === 'set' && b && (b.qlvl || 0) >= 80) return true;
  return false;
}

export function createItemFromSet(setItemId, identified = true) {
  const def = SET_ITEMS.find(x => x.id === setItemId);
  const base = BASES[def.baseId];
  const mods = def.mods.map(([st, mn, mx]) => ({ stat: st, value: randInt(mn, mx), source: 'unique_set' }));
  const natSoc = typeof def.fixedSockets === 'number' ? Math.min(base.maxSoc || 0, def.fixedSockets) : 0;
  return finalizeItemDefenseAndDamage({
    uid: uid('set'),
    baseId: base.id,
    setItemId: def.id,
    setId: def.setId,
    displayName: def.name,
    quality: 'set',
    ilvl: Math.max(85, def.qlvl),
    alvl: Math.max(85, def.qlvl),
    identified,
    ethereal: false,
    sockets: natSoc,
    socketedRunes: [],
    socketedJewels: [],
    affixIds: [],
    corrupted: false,
    corruptionTag: '',
    modifiers: mods
  });
}

// 38 条 T3(开荒 alvl 1~24) -> T2(噩梦 alvl 25~58) -> T1(地狱崇高 alvl 60~85) 全部位全流派词缀池
// 100% 覆盖剑/锤/弓弩/法球骨杖/头盔/头环/胸甲/盾牌/箭袋/魂匣/腰带/戒指/项链/米山三件套，彻底激活亮金刷宝、FP洗练与★LP永恒吞噬！

export function rollBaseImplicitAutomods(base, ilvl = 50) {
  if (!base) return [];
  const auto = [];
  if (base.id === 'zakarum_shield') {
    auto.push({ stat: 'all_resistances', value: randInt(30, 45), source: 'base_implicit' });
  } else if (base.id === 'royal_shield') {
    auto.push({ stat: 'all_resistances', value: randInt(22, 36), source: 'base_implicit' });
  } else if (base.id === 'heraldic_shield') {
    auto.push({ stat: 'all_resistances', value: randInt(12, 26), source: 'base_implicit' });
  } else if (base.subType === 'quiver') {
    auto.push({ stat: 'pierce_arrow_pct', value: base.qlvl >= 60 ? randInt(14, 24) : randInt(8, 15), source: 'base_implicit' });
  } else if (base.subType === 'totem') {
    if (Math.random() < 0.45 && ilvl >= 28) {
      auto.push({ stat: 'summon_pack_power_pct', value: randInt(15, 32), source: 'base_implicit' });
    } else {
      auto.push({ stat: 'all_resistances', value: randInt(8, 18), source: 'base_implicit' });
    }
  } else if (base.subType === 'orb' && Math.random() < 0.65) {
    auto.push({ stat: Math.random() < 0.5 ? 'max_mana' : 'arcane_overclock_pct', value: Math.random() < 0.5 ? randInt(18, 45) : randInt(10, 20), source: 'base_implicit' });
  } else if ((base.id === 'wolf_head' || base.id === 'alpha_helm' || base.id === 'sky_spirit' || base.id === 'totemic_antler_pelt') && Math.random() < 0.7) {
    auto.push({ stat: 'max_life', value: base.qlvl >= 70 ? randInt(24, 48) : randInt(12, 26), source: 'base_implicit' });
  }
  return auto;
}

export const RARE_NAME_PREFIX_POOL = [
  '风暴', '毁灭', '骸骨', '恶魔', '乌鸦', '痛苦', '灰烬', '冥河', '血月', '裂隙',
  '深渊', '荆棘', '苍穹', '暗影', '寒霜', '劫火', '亡魂', '铁血', '狂猎', '秘法'
];
export const RARE_NAME_SUFFIX_BY_SLOT = {
  weapon: ['断罪', '撕裂者', '哀歌', '裁决', '噬魂', '之锋', '狂怒', '破城锤', '穿心刺', '挽歌'],
  shield: ['壁垒', '圣盾', '塔楼', '偏折镜', '铁幕', '棱镜', '守护', '脊骨', '庇护', '誓约'],
  helm: ['王冠', '面纱', '凝视', '角盔', '额饰', '颅骨', '视界', '天启', '残冠', '低语'],
  armor: ['外壳', '裹尸布', '铁甲', '胸铠', '鳞甲', '圣袍', '重铠', '壁甲', '战衣', '龙皮'],
  gloves: ['之握', '铁拳', '利爪', '触碰', '指套', '掌印', '绞索', '护手'],
  boots: ['行者', '踏破', '胫甲', '疾步', '铁蹄', '追猎', '残影', '战靴'],
  belt_eq: ['扣带', '束腰', '锁链', '脊索', '缠绕', '重带', '腰封'],
  jewelry: ['指环', '圣印', '之眼', '挂坠', '心核', '契约', '星环', '魂结']
};

export function buildThematicRareTitle(base) {
  const p = RARE_NAME_PREFIX_POOL[randInt(0, RARE_NAME_PREFIX_POOL.length - 1)];
  const slotKey = (base.slot === 'amulet' || base.slot === 'ring') ? 'jewelry'
    : (RARE_NAME_SUFFIX_BY_SLOT[base.slot] ? base.slot : 'weapon');
  const sArr = RARE_NAME_SUFFIX_BY_SLOT[slotKey];
  const s = sArr[randInt(0, sArr.length - 1)];
  const shortBase = base.name.replace(/\s*\(.*?\)/g, '');
  return `${p}${s} · ${shortBase}`;
}

export function createItemFromUnique(uniqId, identified = true, forceLp = null) {
  const u = UNIQUES.find(x => x.id === uniqId);
  const base = BASES[u.baseId];
  let varCount = 0;
  let varRatioSum = 0;
  const mods = u.mods.map(([stat, min, max]) => {
    const val = randInt(min, max);
    if (max > min) {
      varCount += 1;
      varRatioSum += (val - min) / (max - min);
    }
    return { stat, value: val, source: 'unique_set' };
  });
  const isPerfect = varCount > 0 && (varRatioSum / varCount) >= 0.95;
  const lp = forceLp !== null ? forceLp : (Math.random() < 0.35 ? randInt(1, 2) : 0);
  const eth = Boolean(base.canEth && !u.mods.some(m => m[0] === 'indestructible') && Math.random() < 0.05);
  const natSoc = typeof u.fixedSockets === 'number' ? u.fixedSockets : 0;
  return finalizeItemDefenseAndDamage({
    uid: uid('unq'),
    baseId: base.id,
    displayName: isPerfect ? `${u.name} [★满变]` : u.name,
    isPerfectRoll: isPerfect,
    quality: 'unique',
    uniqueId: u.id,
    isMonsterInfrequent: Boolean(u.isMonsterInfrequent),
    miBossAct: u.miBossAct || 0,
    miBossName: u.miBossName || '',
    ilvl: Math.max(u.qlvl || 50, 85),
    alvl: calcAlvl(Math.max(u.qlvl || 50, 85), base),
    identified,
    ethereal: eth,
    sockets: natSoc,
    socketedRunes: [],
    affixIds: [],
    legendaryPotential: lp,
    isLegendaryFused: false,
    corrupted: false,
    corruptionTag: '',
    modifiers: mods
  });
}

export function createRareItem(baseId, ilvl = 87, identified = true, minAffixes = 4) {
  const base = BASES[baseId];
  const alvl = calcAlvl(ilvl, base);
  const count = randInt(minAffixes, 6);
  const usedGroups = new Set();
  const chosenAffixes = [];
  let pCount = 0, sCount = 0;

  const eligible = AFFIX_POOL.filter(a => a.alvl <= alvl && a.sub.includes(base.subType));
  const shuffled = [...eligible].sort(() => Math.random() - 0.5);
  for (const afx of shuffled) {
    if (chosenAffixes.length >= count) break;
    if (usedGroups.has(afx.group)) continue;
    if (afx.slot === 'prefix' && pCount >= 3) continue;
    if (afx.slot === 'suffix' && sCount >= 3) continue;
    chosenAffixes.push(afx);
    usedGroups.add(afx.group);
    if (afx.slot === 'prefix') pCount++; else sCount++;
  }

  const mods = [...rollBaseImplicitAutomods(base, ilvl)];
  for (const afx of chosenAffixes) {
    for (const [stat, min, max] of afx.mods) {
      mods.push({ stat, value: randInt(min, max), source: 'affix' });
    }
  }
  // 机械师亮金：有孔部位 22% 概率天然自带 1~2 孔（可直接镶宝珠或 22#Um / 13#Shael / 33#Zod）
  const rareSoc = (base.maxSoc > 0 && Math.random() < 0.22) ? randInt(1, Math.min(2, base.maxSoc)) : 0;

  return finalizeItemDefenseAndDamage({
    uid: uid('rar'),
    baseId: base.id,
    displayName: buildThematicRareTitle(base),
    quality: 'rare',
    ilvl,
    alvl,
    identified,
    ethereal: base.canEth && Math.random() < 0.07,
    sockets: rareSoc,
    socketedRunes: [],
    affixIds: chosenAffixes.map(a => a.id),
    forgingPotential: randInt(26, 42) + getGrailBonuses().bonusFp,
    corrupted: false,
    corruptionTag: '',
    modifiers: mods
  });
}

export function createProceduralMagicItem(baseId, ilvl = 50, identified = false) {
  const base = BASES[baseId];
  const alvl = calcAlvl(ilvl, base);
  const shortBase = base.name.replace(/\s*\(.*?\)/g, '');
  const mods = [...rollBaseImplicitAutomods(base, ilvl)];
  let sockets = 0;
  let pfxName = '';
  let sfxName = '';
  let isMagicKeeper = false;

  // 1) 4孔珠宝匠神盾/重甲 (JMoD / 血甲 · v71 收紧常规防具刷屏率，保留君主盾核心追猎)
  const jmodProb = (base.id === 'monarch' || base.subType === 'shield') ? 0.055 : 0.018;
  if (base.maxSoc >= 4 && ilvl >= 45 && Math.random() < jmodProb) {
    sockets = 4;
    pfxName = '珠宝匠之';
    isMagicKeeper = true;
    if (base.subType === 'shield' && Math.random() < 0.45) {
      sfxName = '偏向';
      mods.push({ stat: 'shield_block_bonus_pct', value: randInt(20, 30), source: 'affix' });
      mods.push({ stat: 'faster_hit_recovery', value: 20, source: 'affix' });
    } else {
      sfxName = '巨鲸';
      mods.push({ stat: 'max_life', value: randInt(72, 100), source: 'affix' });
    }
  } else if (['amulet', 'circlet', 'orb', 'totem'].includes(base.subType) && ilvl >= 60 && Math.random() < (base.subType === 'amulet' ? 0.055 : 0.022)) {
    // 2) 蓝装专属突破极限：+3 所有技能 + 高FCR/高生命
    pfxName = '大宗师之';
    mods.push({ stat: 'all_skills', value: 3, source: 'affix' });
    isMagicKeeper = true;
    if (Math.random() < 0.5) {
      sfxName = '疾咏';
      mods.push({ stat: 'faster_cast_rate', value: randInt(15, 25), source: 'affix' });
    } else {
      sfxName = '永生';
      mods.push({ stat: 'max_life', value: randInt(65, 95), source: 'affix' });
    }
  } else if (['ring', 'amulet'].includes(base.subType) && ilvl >= 35 && Math.random() < (base.subType === 'amulet' ? 0.055 : 0.025)) {
    // 3) 蓝装专属双词缀极限寻魔 (+36%~50% MF)
    pfxName = '吉运之';
    sfxName = '圣杯';
    mods.push({ stat: 'magic_find', value: randInt(36, 50), source: 'affix' });
    isMagicKeeper = true;
  } else {
    // 4) 常规随机 1 前缀 + 1 后缀蓝色魔法装备
    const pPool = AFFIX_POOL.filter(a => a.slot === 'prefix' && a.alvl <= alvl && a.sub.includes(base.subType));
    const sPool = AFFIX_POOL.filter(a => a.slot === 'suffix' && a.alvl <= alvl && a.sub.includes(base.subType));
    const hasP = pPool.length > 0 && (Math.random() < 0.75 || sPool.length === 0);
    const hasS = sPool.length > 0 && (Math.random() < 0.75 || !hasP);
    const affixIds = [];
    if (hasP) {
      const p = pPool[randInt(0, pPool.length - 1)];
      pfxName = p.name;
      affixIds.push(p.id);
      for (const [st, mn, mx] of p.mods) mods.push({ stat: st, value: randInt(mn, mx), source: 'affix' });
      if (p.group === 'sk' && p.mods[0][1] >= 3) isMagicKeeper = true;
    }
    if (hasS) {
      const s = sPool[randInt(0, sPool.length - 1)];
      sfxName = s.name;
      affixIds.push(s.id);
      for (const [st, mn, mx] of s.mods) mods.push({ stat: st, value: randInt(mn, mx), source: 'affix' });
      if (s.group === 'cbf' && ilvl < 32) isMagicKeeper = true;
    }
    if (base.maxSoc > 0 && Math.random() < 0.14) sockets = randInt(1, Math.min(2, base.maxSoc));
    return finalizeItemDefenseAndDamage({
      uid: uid('mag'),
      baseId: base.id,
      displayName: `${pfxName}${shortBase}${sfxName ? '·' + sfxName : ''}`,
      quality: 'magic',
      isMagicKeeper,
      ilvl,
      alvl,
      identified,
      ethereal: base.canEth && Math.random() < 0.05,
      sockets,
      socketedRunes: [],
      affixIds,
      corrupted: false,
      corruptionTag: '',
      modifiers: mods
    });
  }

  return finalizeItemDefenseAndDamage({
    uid: uid('mag'),
    baseId: base.id,
    displayName: `${pfxName}${shortBase}${sfxName ? '·' + sfxName : ''}`,
    quality: 'magic',
    isMagicKeeper,
    ilvl,
    alvl,
    identified,
    ethereal: false,
    sockets,
    socketedRunes: [],
    affixIds: [],
    corrupted: false,
    corruptionTag: '',
    modifiers: mods
  });
}

export function createSocketedBase(baseId, sockets, quality = 'normal', ethereal = false, ilvl = 87) {
  const base = BASES[baseId];
  if (quality === 'magic' && sockets < 4) {
    return createProceduralMagicItem(baseId, ilvl, true);
  }
  const mods = [...rollBaseImplicitAutomods(base, ilvl)];
  const shortBase = base.name.replace(/\s*\(.*?\)/g, '');
  let name = base.name;
  if (quality === 'superior') {
    const supRoll = randInt(6, 15);
    name = supRoll === 15 ? `超强的 ${shortBase} [+15%满变]` : `超强的 ${shortBase} [+${supRoll}%]`;
    mods.push({ stat: base.baseDef ? 'enhanced_defense_pct' : 'enhanced_damage_pct', value: supRoll, source: 'base_superior' });
  } else if (quality === 'magic') {
    name = `珠宝匠之${shortBase}·巨鲸`;
    mods.push({ stat: 'max_life', value: randInt(75, 100), source: 'affix' });
  }
  return finalizeItemDefenseAndDamage({
    uid: uid('bas'),
    baseId: base.id,
    displayName: name,
    quality,
    ilvl,
    alvl: calcAlvl(ilvl, base),
    identified: true,
    ethereal,
    sockets,
    socketedRunes: [],
    affixIds: [],
    corrupted: false,
    corruptionTag: '',
    modifiers: mods
  });
}

export function isItemIndestructible(item) {
  if (!item) return false;
  const base = BASES[item.baseId];
  if (base && base.canEth === false) return true;
  if (Array.isArray(item.socketedRunes) && item.socketedRunes.includes('rune_33_zod')) return true;
  return Array.isArray(item.modifiers) && item.modifiers.some(m => m.stat === 'indestructible' && m.value > 0);
}

// 主角无形装备耐久磨损（契约随从 merc_* 槽位 100% 免损永不掉耐久；镶入 33# 萨德 Zod 或不灭词缀恒定满耐久）
export function applyHeroEtherealWear(kind = 'weapon', forcePoints = 0) {
  if (!Game || !Game.equipped || !Game.combat) return false;
  const slots = kind === 'weapon' ? ['weapon'] : ['helm', 'armor', 'shield', 'belt_eq', 'gloves', 'boots'];
  const candidates = slots
    .map(sl => Game.equipped[sl])
    .filter(it => it && it.identified && it.ethereal && !it.ethBroken && !isItemIndestructible(it));
  if (candidates.length === 0) return false;

  let loss = forcePoints;
  if (loss <= 0) {
    const accKey = kind === 'weapon' ? 'ethWepWearAcc' : 'ethArmWearAcc';
    Game.combat[accKey] = (Game.combat[accKey] || 0) + 1;
    if (Game.combat[accKey] >= 10) {
      Game.combat[accKey] = 0;
      loss = 1;
    }
  }
  if (loss <= 0) return false;

  const target = candidates[randInt(0, candidates.length - 1)];
  const maxD = target.ethMaxDur || (BASES[target.baseId]?.baseDamage ? 42 : 36);
  target.ethMaxDur = maxD;
  const curD = typeof target.ethDur === 'number' ? target.ethDur : maxD;
  target.ethDur = Math.max(0, curD - loss);
  if (target.ethDur <= 0) {
    target.ethBroken = true;
    pushLog(`⚠ 无形装备【${target.displayName}】耐久耗尽破损 (0/${maxD})！属性已失效，镶入 33# 萨德(Zod) 可重铸不灭！（随从穿戴无形永不磨损）`, 'text-red-400 font-bold');
    showToast(`无形【${target.displayName}】耐久耗尽破损！可镶 33# Zod 重铸不灭`, 'error');
  } else if (target.ethDur === 5) {
    pushLog(`⚠ 无形装备【${target.displayName}】耐久仅余 5/${maxD}，请留意镶嵌 33# 萨德或转交随从穿戴！`, 'text-amber-300');
  }
  return true;
}

export function finalizeItemDefenseAndDamage(item) {
  const base = BASES[item.baseId];
  if (!base) return item;
  if (item.ethereal) {
    const defMax = base.baseDamage ? 42 : 36;
    if (typeof item.ethMaxDur !== 'number') item.ethMaxDur = defMax;
    if (typeof item.ethDur !== 'number') item.ethDur = item.ethMaxDur;
    if (isItemIndestructible(item)) {
      item.ethBroken = false;
      item.ethDur = item.ethMaxDur;
    }
  } else {
    item.ethBroken = false;
  }
  if (base.baseDef) {
    const ed = item.modifiers.filter(m => m.stat === 'enhanced_defense_pct').reduce((s, m) => s + m.value, 0);
    const flat = item.modifiers.filter(m => m.stat === 'flat_defense').reduce((s, m) => s + m.value, 0);
    let raw = ed > 0 ? base.baseDef[1] + 1 : (item.rawDefRoll || randInt(base.baseDef[0], base.baseDef[1]));
    item.rawDefRoll = raw;
    if (item.ethereal) raw = Math.floor(raw * 1.5);
    item.defense = Math.floor((raw * (100 + ed)) / 100) + flat;
  }
  if (base.baseDamage) {
    const ed = item.modifiers.filter(m => m.stat === 'enhanced_damage_pct').reduce((s, m) => s + m.value, 0);
    let [mn, mx] = base.baseDamage;
    if (item.ethereal) { mn = Math.floor(mn * 1.5); mx = Math.floor(mx * 1.5); }
    item.weaponDamage = [Math.floor((mn * (100 + ed)) / 100), Math.floor((mx * (100 + ed)) / 100)];
  }
  return item;
}

export function getUsedSocketCount(item) {
  if (!item) return 0;
  return (item.socketedRunes ? item.socketedRunes.length : 0) + (item.socketedJewels ? item.socketedJewels.length : 0);
}

export function calcRuneReqLevelForHost(host, rune) {
  if (!rune || rune.order === 15) return 1;
  if (host && (host.ilvl || 1) <= 5 && rune.order <= 12) return 1;
  return rune.order <= 7 ? 15 + Math.max(0, rune.order - 5)
    : (rune.order <= 15 ? 15 + rune.order : Math.min(69, 30 + rune.order));
}

// 执行符文镶嵌与原版四重符文之语校验（含 P2-1 在穿装备防卡手等级保护 & P2-2 圣杯变量下限抬升特权）
export function socketRuneIntoItem(host, runeId, silent = false) {
  if (host.corrupted) {
    if (!silent) showToast('已腐化装备结构已封锁，无法更改镶嵌', 'error');
    return false;
  }
  if (!Array.isArray(host.socketedJewels)) host.socketedJewels = [];
  const usedSoc = getUsedSocketCount(host);
  if (host.sockets <= 0 || usedSoc >= host.sockets) {
    if (!silent) showToast('该装备已无空闲插槽（可用 15# Hel 洗孔）', 'error');
    return false;
  }
  if ((Game.drawer.runes[runeId] || 0) <= 0) {
    if (!silent) showToast('通货抽屉中该符文库存不足', 'error');
    return false;
  }
  const rune = RUNE_MAP[runeId];
  if (!rune) return false;
  // P2-1 在穿装备镶嵌高号符文防卡手校验（即使 silent 批量镶嵌模式也强制拦截，杜绝半成品吞符文！）
  if (typeof findItemAnywhere === 'function') {
    const locInfo = findItemAnywhere(host.uid);
    if (locInfo && locInfo.loc === 'equipped' && !((host.ilvl || 1) <= 5 && rune.order <= 12)) {
      const rReqLvl = calcRuneReqLevelForHost(host, rune);
      const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
      const heroLvl = sl ? (sl.level || 85) : 85;
      if (rReqLvl > heroLvl && rune.order !== 15) {
        showToast(`防卡手保护：向已穿戴装备镶入【${rune.name}】会将穿戴门槛升至 Lv.${rReqLvl}（当前 Lv.${heroLvl}）！请先升至 Lv.${rReqLvl} 或在备用底材上制作`, 'warn');
        return false;
      }
    }
  }

  const base = BASES[host.baseId];
  Game.drawer.runes[runeId] -= 1;
  host.socketedRunes.push(runeId);

  const slotType = base.slot === 'shield' ? 'shield' : (base.baseDamage ? 'weapon' : 'armor');
  const [rStat, rVal] = rune.eff[slotType];
  host.modifiers.push({ stat: rStat, value: rVal, source: 'socketable' });
  finalizeItemDefenseAndDamage(host);
  SoundFx.socketClink();

  // 检查是否刚好用纯符文镶满所有孔并校验四重铁律
  if (host.socketedRunes.length === host.sockets && host.socketedJewels.length === 0) {
    if (host.quality === 'normal' || host.quality === 'superior') {
      const matchedRw = RUNEWORDS.find(rw =>
        rw.seq.length === host.sockets &&
        matchesRunewordBase(rw, base) &&
        rw.seq.every((rid, idx) => rid === host.socketedRunes[idx])
      );
      if (matchedRw) {
        host.activeRunewordId = matchedRw.id;
        const grailFloor = (typeof getGrailBonuses === 'function') ? (getGrailBonuses().rwRollFloorRatio || 0) : 0;
        let varCnt = 0;
        let varRatioSum = 0;
        for (const [st, mn, mx] of matchedRw.mods) {
          const effMin = mn + Math.floor((mx - mn) * grailFloor);
          const rolledVal = randInt(effMin, mx);
          if (mx > mn) {
            varCnt += 1;
            varRatioSum += (rolledVal - mn) / (mx - mn);
          }
          host.modifiers.push({ stat: st, value: rolledVal, source: 'runeword' });
        }
        const rollPct = varCnt > 0 ? Math.round((varRatioSum / varCnt) * 100) : 100;
        const isPerfRw = rollPct >= 96;
        host.rwRollQualityPct = rollPct;
        host.isPerfectRoll = isPerfRw;
        host.displayName = `${matchedRw.name} [${base.name}]${isPerfRw ? ' [★满变]' : ''}`;
        finalizeItemDefenseAndDamage(host);
        Game.grail.runewords.add(matchedRw.id);
        SoundFx.forgeAwakenChord();
        if (!silent) {
          const blessNote = isPerfRw ? `（★变量品级 ${rollPct}% · 传世满变！）` : `（变量品级 ${rollPct}%）`;
          pushLog(`★【赫拉迪姆符语铭刻】成功唤醒【${host.displayName}】${blessNote}！`, 'q-unique font-bold');
          showToast(`符文之语觉醒：${matchedRw.name} ${blessNote}`, 'gold');
          if (true) {
            getUiHooks().triggerForgeCeremony({
              kind: 'runeword',
              title: host.displayName,
              subtitle: `符文序列共鸣完成 · 变量品级 ${rollPct}%${isPerfRw ? ' ★神品满变' : ''}`,
              runes: matchedRw.seq.map(rid => RUNE_MAP[rid]?.name || rid),
              itemUid: host.uid
            });
          }
        }
      } else if (!silent) {
        showToast('插槽已满，但符文顺序或底材类型未匹配任何符文之语（可用 15# Hel 洗孔重镶）', 'warn');
      }
    } else if (!silent) {
      pushLog(`已将【${rune.name}】镶入特殊装备【${host.displayName}】孔槽，散装符文属性已生效！`, 'text-amber-200');
      showToast(`已镶入【${rune.name}】（特殊品质装备生效单颗符文属性，也可镶彩虹刻面宝珠）`, 'info');
    }
  }
  if (!silent && typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  return true;
}

// 赫拉迪姆宝珠镶嵌（支持静态暗金刻面、★基石机制宝珠与程序化随机亮金宝珠！）
export function resolveSocketedJewelLabel(host, jToken) {
  if (JEWEL_MAP[jToken]) return JEWEL_MAP[jToken].name;
  if (host && host.socketedJewelMetas && host.socketedJewelMetas[jToken]) {
    return host.socketedJewelMetas[jToken].name;
  }
  return '亮金赫拉迪姆宝珠';
}

export function socketJewelIntoItem(host, jewelId, silent = false) {
  if (!host || host.corrupted) {
    if (!silent) showToast('已腐化装备无法更改镶嵌', 'error');
    return false;
  }
  if (!Array.isArray(host.socketedJewels)) host.socketedJewels = [];
  if (host.sockets <= 0 || getUsedSocketCount(host) >= host.sockets) {
    if (!silent) showToast('该装备已无空闲插槽（可用 15# Hel 洗孔）', 'error');
    return false;
  }
  // 分支 A：收纳匣内的随机变量宝珠（含 rjwl_ 亮金珠 & vjwl_ 暗金刻面/★基石变量珠）
  if (typeof jewelId === 'string' && (jewelId.startsWith('rjwl_') || jewelId.startsWith('vjwl_'))) {
    if (!Array.isArray(Game.drawer.customJewels)) Game.drawer.customJewels = [];
    const cIdx = Game.drawer.customJewels.findIndex(x => x && x.uid === jewelId);
    if (cIdx < 0) {
      if (!silent) showToast('未在宝珠收纳匣中找到该宝珠', 'warn');
      return false;
    }
    const cJwl = Game.drawer.customJewels[cIdx];
    const hostSlotNameA = (BASES[host.baseId] && BASES[host.baseId].slot) || '';
    const isHeroOnlyKsA = Array.isArray(cJwl.mods) && cJwl.mods.some(([stK]) => ['ks_elem_overload', 'ks_mind_over_matter', 'ks_charge_preserve_pct', 'ks_blood_magic'].includes(stK));
    if (hostSlotNameA.startsWith('merc_') && isHeroOnlyKsA) {
      if (!silent) showToast('该★基石宝珠仅作用于主角技能/法力池！随从装备可镶嵌【★授印同心】【★铁壁反震】、元素刻面或亮金宝珠', 'warn');
      return false;
    }
    Game.drawer.customJewels.splice(cIdx, 1);
    host.socketedJewels.push(cJwl.uid);
    if (!host.socketedJewelMetas) host.socketedJewelMetas = {};
    host.socketedJewelMetas[cJwl.uid] = {
      name: cJwl.name,
      desc: cJwl.desc,
      tier: cJwl.tier || 'rare',
      baseJewelId: cJwl.baseJewelId || null,
      rollQualityPct: cJwl.rollQualityPct
    };
    for (const [st, val] of cJwl.mods) {
      host.modifiers.push({ stat: st, value: val, source: 'socketable' });
    }
    finalizeItemDefenseAndDamage(host);
    if (cJwl.tier === 'keystone') SoundFx.forgeAwakenChord();
    else if (cJwl.tier === 'unique') SoundFx.uniqueDrop();
    else SoundFx.socketClink();
    if (!silent) {
      const logCls = cJwl.tier === 'keystone' ? 'q-keystone font-bold' : (cJwl.tier === 'unique' ? 'q-unique font-bold' : 'q-rare font-bold');
      pushLog(`❖ 宝珠镶嵌成功：已将【${cJwl.name}】(${cJwl.desc}) 镶入【${host.displayName}】！`, logCls);
      showToast(`已将【${cJwl.name}】镶入【${host.displayName}】！`, 'gold');
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
        ChronicleRuntime.syncLedgerScopesAndSave();
      }
    }
    return true;
  }

  // 分支 B：静态暗金刻面 / 经典宝珠 / ★基石机制宝珠
  const jwl = JEWEL_MAP[jewelId];
  if (!jwl || (Game.drawer.jewels[jewelId] || 0) <= 0) {
    if (!silent) showToast('宝珠抽屉中该赫拉迪姆宝珠库存不足（刷精英掉落或用粉尘雕琢）', 'warn');
    return false;
  }
  const hostSlotName = (BASES[host.baseId] && BASES[host.baseId].slot) || '';
  const isHeroOnlyKeystone = Array.isArray(jwl.mods) && jwl.mods.some(([stK]) => ['ks_elem_overload', 'ks_mind_over_matter', 'ks_charge_preserve_pct', 'ks_blood_magic'].includes(stK));
  if (hostSlotName.startsWith('merc_') && isHeroOnlyKeystone) {
    if (!silent) showToast('该★基石宝珠仅作用于主角技能/法力池！随从装备可镶嵌【★授印同心】【★铁壁反震】、元素刻面或亮金宝珠', 'warn');
    return false;
  }
  Game.drawer.jewels[jewelId] -= 1;
  host.socketedJewels.push(jewelId);
  for (const [st, val] of jwl.mods) {
    host.modifiers.push({ stat: st, value: val, source: 'socketable' });
  }
  finalizeItemDefenseAndDamage(host);
  if (jwl.tier === 'keystone') SoundFx.forgeAwakenChord();
  else SoundFx.uniqueDrop();
  if (!silent) {
    pushLog(`❖ 宝珠镶嵌成功：已将【${jwl.name}】镶入【${host.displayName}】！`, jwl.tier === 'keystone' ? 'q-keystone font-bold' : 'q-unique font-bold');
    showToast(`已将【${jwl.name}】镶入【${host.displayName}】！`, 'gold');
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
      ChronicleRuntime.syncLedgerScopesAndSave();
    }
  }
  return true;
}

export const JEWEL_VAULT_MAX_CAP = 60;

export function getJewelSalvageDustValue(cj: any): number {
  if (!cj) return 8;
  if (cj.tier === 'keystone') return 18;
  if (cj.tier === 'unique') return 12;
  return 8;
}

export function addCustomJewelToVault(jwlObj: any): { stored: boolean; autoSalvagedLow?: string } {
  if (!jwlObj) return { stored: false };
  if (!Array.isArray(Game.drawer.customJewels)) Game.drawer.customJewels = [];
  if (Game.drawer.customJewels.length < JEWEL_VAULT_MAX_CAP) {
    Game.drawer.customJewels.unshift(jwlObj);
    return { stored: true };
  }
  const tierRank = (t: string) => (t === 'keystone' ? 3 : (t === 'unique' ? 2 : 1));
  let worstIdx = -1;
  let worstScore = 999999;
  for (let i = 0; i < Game.drawer.customJewels.length; i++) {
    const cur = Game.drawer.customJewels[i];
    if (!cur || cur.locked || cur.isPerfect) continue;
    const sc = tierRank(cur.tier || 'rare') * 1000 + (cur.rollQualityPct ?? 50);
    if (sc < worstScore) {
      worstScore = sc;
      worstIdx = i;
    }
  }
  const incomingScore = tierRank(jwlObj.tier || 'rare') * 1000 + (jwlObj.rollQualityPct ?? 50);
  if (worstIdx >= 0 && (jwlObj.isPerfect || incomingScore >= worstScore)) {
    const removed = Game.drawer.customJewels.splice(worstIdx, 1)[0];
    const dust = getJewelSalvageDustValue(removed);
    Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + dust;
    Game.drawer.customJewels.unshift(jwlObj);
    return { stored: true, autoSalvagedLow: `${removed.name}(+${dust}尘)` };
  }
  const fallbackDust = getJewelSalvageDustValue(jwlObj);
  Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + fallbackDust;
  return { stored: false };
}

export function carveRandomJewelWithDust() {
  if ((Game.drawer.materials.arcane_dust || 0) < 15) {
    showToast('雕琢宝珠需要 15 奥术粉尘（分解未锁黄蓝装或刷怪可快速获取）', 'warn');
    return;
  }
  Game.drawer.materials.arcane_dust -= 15;
  const r = Math.random();
  if (r < 0.64) {
    const rareJwl = rollProceduralRareJewel();
    const res = addCustomJewelToVault(rareJwl);
    if (rareJwl.isPerfect) {
      SoundFx.t0GrailDrop();
      getUiHooks().triggerT0DropCeremony({
        tier: 'unique',
        title: rareJwl.name,
        subTag: `4词缀满变亮金神珠 · ${rareJwl.desc}`,
        itemUid: null
      });
    } else {
      SoundFx.uniqueDrop();
    }
    pushLog(`❖ 亮金宝珠雕琢出炉：获得【${rareJwl.name}】(${rareJwl.desc})${res.stored ? '，已收入 60 槽宝珠收纳匣' : '（收纳匣已满锁，自动折算粉尘）'}！`, 'q-rare font-bold');
    showToast(`雕琢出炉：【${rareJwl.name}】(${rareJwl.desc})`, 'gold');
  } else {
    const ksPool = HORADRIC_JEWELS.filter(j => j.tier === 'keystone');
    const uniqPool = HORADRIC_JEWELS.filter(j => j.tier !== 'keystone');
    const picked = (r >= 0.91 && ksPool.length > 0)
      ? ksPool[randInt(0, ksPool.length - 1)]
      : uniqPool[randInt(0, uniqPool.length - 1)];
    const rolledVar = rollVariableHoradricJewel(picked);
    const res = addCustomJewelToVault(rolledVar);
    if (rolledVar.tier === 'keystone' || rolledVar.isPerfect) {
      SoundFx.t0GrailDrop();
      getUiHooks().triggerT0DropCeremony({
        tier: rolledVar.tier === 'keystone' ? 'keystone' : 'unique',
        title: rolledVar.name,
        subTag: `${rolledVar.isPerfect ? '★100%完美满变 · ' : ''}${rolledVar.desc}`,
        itemUid: null
      });
    } else {
      SoundFx.uniqueDrop();
    }
    pushLog(`❖ 赫拉迪姆宝珠雕琢揭晓：获得【${rolledVar.name}】(${rolledVar.desc})${res.autoSalvagedLow ? ` [满匣自动汰换 ${res.autoSalvagedLow}]` : ''}！`, rolledVar.tier === 'keystone' ? 'q-keystone font-bold' : 'q-unique font-bold');
    showToast(`雕琢出炉：【${rolledVar.name}】已存入宝珠收纳匣！`, 'gold');
  }
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  renderAll();
}

export function carveKeystoneJewelWithShard() {
  if ((Game.drawer.materials.arcane_dust || 0) < 45 || (Game.drawer.materials.worldstone_shard || 0) < 1) {
    showToast('定向凝练需要 45 奥术粉尘 + 1 世界之石碎片（刷恐怖地带精英掉落）', 'warn');
    return;
  }
  Game.drawer.materials.arcane_dust -= 45;
  Game.drawer.materials.worldstone_shard -= 1;
  const highPool = HORADRIC_JEWELS.filter(j => j.tier === 'keystone' || j.id.startsWith('jwl_facet_'));
  const picked = highPool[randInt(0, highPool.length - 1)];
  const rolledVar = rollVariableHoradricJewel(picked);
  addCustomJewelToVault(rolledVar);
  SoundFx.t0GrailDrop();
  getUiHooks().triggerT0DropCeremony({
    tier: rolledVar.tier === 'keystone' ? 'keystone' : 'unique',
    title: rolledVar.name,
    subTag: `世界石凝练 · ${rolledVar.desc}`,
    itemUid: null
  });
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  pushLog(`★【世界石基石凝练】成功唤醒变量神珠【${rolledVar.name}】(${rolledVar.desc})！`, 'q-keystone font-bold');
  showToast(`凝练成功：获得【${rolledVar.name}】！`, 'gold');
  renderAll();
}

export function salvageUnlockedCustomJewels() {
  if (!Array.isArray(Game.drawer.customJewels) || Game.drawer.customJewels.length === 0) {
    showToast('当前宝珠收纳匣为空', 'info');
    return;
  }
  const kept = [];
  let salvaged = 0;
  let dustGain = 0;
  for (const cj of Game.drawer.customJewels) {
    const isProtectedHighTier = cj && (cj.locked || cj.isPerfect || cj.tier === 'unique' || cj.tier === 'keystone');
    if (isProtectedHighTier) {
      kept.push(cj);
    } else if (cj) {
      salvaged += 1;
      dustGain += getJewelSalvageDustValue(cj);
    }
  }
  if (salvaged <= 0) {
    showToast('没有未锁定的普通亮金宝珠可拆解（暗金刻面/基石请用【拆解非满变】或解锁后处理）', 'info');
    return;
  }
  Game.drawer.customJewels = kept;
  Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + dustGain;
  SoundFx.socketClink();
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  pushLog(`❖ 批量拆解闲置亮金宝珠 ×${salvaged} → 回收奥术粉尘 +${dustGain}（🔒锁定珠与刻面/基石已保留）`, 'text-amber-300');
  showToast(`已拆解 ${salvaged} 颗未锁亮金宝珠 → 奥术粉尘 +${dustGain}`, 'gold');
  renderAll();
}

export function salvageSingleCustomJewel(jewelUid: string): boolean {
  if (!Array.isArray(Game.drawer.customJewels)) return false;
  const idx = Game.drawer.customJewels.findIndex(x => x && x.uid === jewelUid);
  if (idx < 0) return false;
  const cj = Game.drawer.customJewels[idx];
  if (cj.locked) {
    showToast(`【${cj.name}】处于 🔒锁定保护状态，如需单独拆解请先解锁`, 'warn');
    return false;
  }
  const dust = getJewelSalvageDustValue(cj);
  Game.drawer.customJewels.splice(idx, 1);
  Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + dust;
  SoundFx.socketClink();
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  pushLog(`❖ 已拆解宝珠【${cj.name}】→ 回收奥术粉尘 +${dust}`, 'text-sky-300');
  showToast(`已拆解【${cj.name}】→ 奥术粉尘 +${dust}`, 'info');
  renderAll();
  return true;
}

export function salvageImperfectCustomJewels() {
  if (!Array.isArray(Game.drawer.customJewels) || Game.drawer.customJewels.length === 0) {
    showToast('当前宝珠收纳匣为空', 'info');
    return 0;
  }
  const kept = [];
  let salvaged = 0;
  let dustGain = 0;
  for (const cj of Game.drawer.customJewels) {
    if (cj && (cj.locked || cj.isPerfect)) {
      kept.push(cj);
    } else if (cj) {
      salvaged += 1;
      dustGain += getJewelSalvageDustValue(cj);
    }
  }
  if (salvaged <= 0) {
    showToast('收纳匣内所有宝珠均为【★满变】或处于【🔒锁定】保护状态', 'info');
    return 0;
  }
  Game.drawer.customJewels = kept;
  Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + dustGain;
  SoundFx.socketClink();
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  pushLog(`♻【收纳匣精炼清理】已拆解未锁非满变宝珠 ×${salvaged} → 回收奥术粉尘 +${dustGain}（★满变与🔒锁定珠 100% 保留）！`, 'text-emerald-300 font-semibold');
  showToast(`♻ 已拆解 ${salvaged} 颗非满变宝珠 → 奥术粉尘 +${dustGain}`, 'gold');
  renderAll();
  return salvaged;
}

export function reconcileIncompatibleOffhand(mainSlot: 'weapon' | 'alt_weapon' = 'weapon', silent = false) {
  if (!Game || !Game.equipped) return null;
  const offSlot = mainSlot === 'alt_weapon' ? 'alt_shield' : 'shield';
  const mainIt = Game.equipped[mainSlot];
  const offIt = Game.equipped[offSlot];
  if (!offIt) return null;
  const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
  const activePri = sl ? (sl.primaryMastery || 'storm_sorcery') : 'storm_sorcery';
  const compat = checkWeaponOffhandPairCompat(mainIt, offIt, activePri);
  if (compat.ok) return null;
  Game.equipped[offSlot] = null;
  returnReplacedGearToSafeContainer(offIt);
  if (!silent) {
    pushLog(`⚔ 主副手握持校准：因装备【${mainIt?.displayName || '新主手武器'}】，冲突副手【${offIt.displayName}】已自动安全卸回行囊/仓库。`, 'text-amber-300');
    showToast(`已自动卸下冲突副手【${offIt.displayName}】`, 'info');
  }
  return offIt;
}

// P2-1 符文抽屉一键保留余量批量合阶（自动为 1#~28# 每种符文保留 keepReserve=2 枚底材余量，绝不吃空常用符文！）
export function bulkCombineRunesWithReserve(keepReserve = 2) {
  let totalBatches = 0;
  let highestCreated = null;
  for (let i = 0; i < RUNES.length - 1; i++) {
    const curR = RUNES[i];
    const nextR = RUNES[i + 1];
    if (curR.order >= 29) break; // 29# Sur / 30# Ber / 31# Jah 高号符文交由玩家手动决策，避免误合贝符文
    const need = curR.order >= 21 ? 2 : 3;
    const curCnt = Game.drawer.runes[curR.id] || 0;
    const surplus = curCnt - keepReserve;
    if (surplus >= need) {
      const batches = Math.floor(surplus / need);
      Game.drawer.runes[curR.id] -= batches * need;
      Game.drawer.runes[nextR.id] = (Game.drawer.runes[nextR.id] || 0) + batches;
      Game.grail.runes.add(nextR.id);
      totalBatches += batches;
      highestCreated = nextR;
    }
  }
  if (totalBatches <= 0) {
    showToast(`当前 1#~28# 符文在扣除各 ${keepReserve} 枚保底余量后暂无可批量升阶项`, 'info');
    return 0;
  }
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  SoundFx.runeDrop(highestCreated ? highestCreated.order : 15);
  pushLog(`⚡【赫拉迪姆批量合阶】已为低中号符文各保留 ${keepReserve} 枚余量，连续完成 ${totalBatches} 组升阶（最高合至【${highestCreated.name}】）！`, 'q-rune font-bold');
  showToast(`批量合阶完成！共合成 ${totalBatches} 组（最高至 ${highestCreated.name}，各留 ${keepReserve} 枚保底）`, 'gold');
  renderAll();
  return totalBatches;
}

export function unsocketWithHel(host) {
  if (host.corrupted) {
    showToast('已腐化装备无法洗孔', 'error');
    return;
  }
  if (!Array.isArray(host.socketedJewels)) host.socketedJewels = [];
  if (getUsedSocketCount(host) === 0) {
    showToast('该装备孔内没有镶嵌物', 'warn');
    return;
  }
  if ((Game.drawer.runes.rune_15_hel || 0) <= 0) {
    showToast('缺少 15# 海尔 (Hel) 符文', 'error');
    return;
  }
  const wasRunewordOrWhite = Boolean(host.activeRunewordId) || host.quality === 'normal' || host.quality === 'superior';
  Game.drawer.runes.rune_15_hel -= 1;
  host.socketedRunes = [];
  host.socketedJewels = [];
  host.socketedJewelMetas = {};
  host.activeRunewordId = null;
  host.modifiers = host.modifiers.filter(m => m.source !== 'socketable' && m.source !== 'runeword');
  const base = BASES[host.baseId];
  if (wasRunewordOrWhite) {
    const ethPfx = host.ethereal ? '无形的 ' : '';
    host.displayName = ethPfx + (host.quality === 'superior' ? '超强的 ' + base.name : base.name);
  }
  finalizeItemDefenseAndDamage(host);
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  SoundFx.socketClink();
  showToast(`已消耗 15# Hel 洗空【${host.displayName}】插槽（装备原名与固有词缀完好保留）！`, 'info');
}

export function initStarterLoadout() {
  // 初始穿戴：眼球 + 海蛇皮 + 亮金头环 + 32%精神统盾；米山穿戴无形无限巨长斧
  Game.equipped.weapon = createItemFromUnique('uniq_oculus', true, 1);
  Game.equipped.armor = createItemFromUnique('uniq_vipermagi', true, 2);
  Game.equipped.helm = createRareItem('diadem', 88, true, 4);

  const spiritShield = createSocketedBase('monarch', 4, 'normal', false);
  Game.drawer.runes.rune_07_tal += 1;
  Game.drawer.runes.rune_10_thul += 1;
  Game.drawer.runes.rune_09_ort += 1;
  Game.drawer.runes.rune_11_amn += 1;
  socketRuneIntoItem(spiritShield, 'rune_07_tal', true);
  socketRuneIntoItem(spiritShield, 'rune_10_thul', true);
  socketRuneIntoItem(spiritShield, 'rune_09_ort', true);
  socketRuneIntoItem(spiritShield, 'rune_11_amn', true);
  Game.equipped.shield = spiritShield;

  const infinityPolearm = createSocketedBase('giant_thresher', 4, 'superior', true);
  infinityPolearm.activeRunewordId = 'rw_infinity';
  infinityPolearm.socketedRunes = ['rune_30_ber', 'rune_23_mal', 'rune_30_ber', 'rune_24_ist'];
  infinityPolearm.displayName = '无限 (Infinity) [无形巨长斧]';
  infinityPolearm.modifiers.push(
    { stat: 'conviction_aura_lvl', value: 12, source: 'runeword' },
    { stat: 'enhanced_damage_pct', value: 305, source: 'runeword' },
    { stat: 'enemy_light_res_pierce', value: 51, source: 'runeword' },
    { stat: 'crushing_blow_pct', value: 40, source: 'runeword' }
  );
  finalizeItemDefenseAndDamage(infinityPolearm);
  Game.equipped.merc_weapon = infinityPolearm;

  // 永久箱预置丰富实验品：未鉴定带 2LP 军帽、3孔超强执政官铠甲（可直接做谜团！）、4孔灰统盾、4孔蓝统盾（防坑演示）、高潜能亮金权冠
  const unidShako = createItemFromUnique('uniq_shako', false, 2);
  const enigmaBase = createSocketedBase('archon_plate', 3, 'superior', false);
  const blankMonarch = createSocketedBase('monarch', 4, 'normal', false);
  const trapBlueMonarch = createSocketedBase('monarch', 4, 'magic', false);
  const craftDiadem = createRareItem('diadem', 90, true, 4);

  // 米山头甲独立配装：无形安达利尔的面貌 (+20% IAS, +10% LL, -30%火抗) + 无形背信执政官甲 (+45% IAS, +15%物免, +60%全抗)
  const andyHelm = finalizeItemDefenseAndDamage({
    uid: uid('mhlm'), baseId: 'demonhead_merc', displayName: '安达利尔的面貌 [无形米山头]', quality: 'unique',
    ilvl: 88, alvl: 88, identified: true, ethereal: true, sockets: 0, socketedRunes: [], affixIds: [],
    legendaryPotential: 1, isLegendaryFused: false, corrupted: false,
    modifiers: [{ stat: 'all_skills', value: 2, source: 'unique_set' }, { stat: 'increased_attack_speed', value: 20, source: 'unique_set' }, { stat: 'life_leech_pct', value: 10, source: 'unique_set' }, { stat: 'fire_resist', value: -30, source: 'unique_set' }]
  });
  const treacheryArmor = finalizeItemDefenseAndDamage({
    uid: uid('marm'), baseId: 'merc_archon', displayName: '背信 (Treachery) [无形米山甲·15级影散]', quality: 'superior',
    activeRunewordId: 'rw_treachery', ilvl: 88, alvl: 88, identified: true, ethereal: true, sockets: 3, socketedRunes: ['rune_10_thul', 'rune_15_hel', 'rune_08_ral'], affixIds: [],
    corrupted: false,
    modifiers: [{ stat: 'increased_attack_speed', value: 45, source: 'runeword' }, { stat: 'all_resistances', value: 60, source: 'runeword' }, { stat: 'damage_reduced_pct', value: 15, source: 'runeword' }, { stat: 'shadow_ambush', value: 1, source: 'runeword' }]
  });
  Game.equipped.merc_helm = andyHelm;
  Game.equipped.merc_armor = treacheryArmor;

  // 预置无孔底材供【5. 方块1d6打孔与拉苏克】直接体验：无孔无形巨长斧 (50%出4孔无限底材) + 无孔超强执政官铠甲 (测试方块拒绝超强防坑规则！)
  const unsocEthThresher = createSocketedBase('giant_thresher', 0, 'normal', true);
  unsocEthThresher.displayName = '无形的 巨长斧 (0孔白板)';
  const unsocSupArchon = createSocketedBase('archon_plate', 0, 'superior', false);

  Game.stash.push(unsocEthThresher, unsocSupArchon, unidShako, enigmaBase, blankMonarch, craftDiadem, trapBlueMonarch);
  Game.selectedItemUid = unidShako.uid;
  Game.wsSelectedHostUid = enigmaBase.uid;
}


export function getAutoEquipCandidatePriorityTuple(it) {
  if (!it) return [-1, -1, -1, -1];
  const qRankMap = { unique: 6, crafted: 5, set: 4, rare: 3, magic: 2, superior: 1, normal: 0 };
  const qScore = it.activeRunewordId ? 7 : (qRankMap[it.quality] ?? 0);
  const modCnt = Array.isArray(it.modifiers) ? it.modifiers.length : 0;
  const baseMetric = Array.isArray(it.weaponDamage)
    ? Math.round((it.weaponDamage[0] + it.weaponDamage[1]) * 0.5)
    : (it.defense || 0);
  return [it.ilvl || 1, qScore, modCnt, baseMetric];
}

export function compareAutoEquipCandidatesDesc(a, b) {
  const ta = getAutoEquipCandidatePriorityTuple(a);
  const tb = getAutoEquipCandidatePriorityTuple(b);
  for (let i = 0; i < ta.length; i++) {
    if (tb[i] !== ta[i]) return tb[i] - ta[i];
  }
  return 0;
}

// 无副作用扫描随身行囊内可触发一键换装（iLvl 高于当前对应部位且主角当前可穿戴）的部位数
export function countAutoEquipUpgradesInBag() {
  if (!Game || !Array.isArray(Game.bag) || Game.bag.length === 0) return 0;
  const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
  const activePri = sl ? (sl.primaryMastery || 'storm_sorcery') : 'storm_sorcery';
  const usedUids = new Set();
  let upgradeSlots = 0;

  const stdSlots = ['weapon', 'helm', 'armor', 'shield', 'amulet', 'belt_eq', 'gloves', 'boots'];
  const activeDoc = sl?.charBuild?.doctrine === 'B' ? 'B' : 'A';
  let simulatedMainItem = Game.equipped.weapon || null;
  let simulatedMainWeaponIsClaw = Boolean(simulatedMainItem && CLAW_BASE_IDS.includes(simulatedMainItem.baseId));
  let simulatedMainWeaponIsWarriorDw = Boolean(simulatedMainItem && WARRIOR_DUAL_WIELD_BASE_IDS.includes(simulatedMainItem.baseId));
  let simulatedMainWeaponIsHandXbow = Boolean(simulatedMainItem && HAND_XBOW_BASE_IDS.includes(simulatedMainItem.baseId));
  const curShieldIsWeapon = Boolean(Game.equipped.shield && BASES[Game.equipped.shield.baseId]?.slot === 'weapon');
  const virtualPool = Game.bag.slice();

  for (const slot of stdSlots) {
    const curIt = (slot === 'shield' && Game.equipped.shield && !checkWeaponOffhandPairCompat(simulatedMainItem, Game.equipped.shield, activePri).ok)
      ? null
      : Game.equipped[slot];
    const curIlvl = curIt ? (curIt.ilvl || 1) : 0;
    const cands = virtualPool.filter(it => {
      if (!it || it.ethBroken || usedUids.has(it.uid)) return false;
      const base = BASES[it.baseId];
      if (!base || base.slot.startsWith('merc_')) return false;
      if (slot === 'shield' && !checkWeaponOffhandPairCompat(simulatedMainItem, it, activePri).ok) return false;
      const matchDirect = base.slot === slot;
      const matchOffhandClaw = (slot === 'shield' && activePri === 'shadow_assassin' && simulatedMainWeaponIsClaw && CLAW_BASE_IDS.includes(it.baseId));
      const matchOffhandWarriorDw = (slot === 'shield' && activePri === 'zealot_penitent' && (activeDoc === 'A' || curShieldIsWeapon) && simulatedMainWeaponIsWarriorDw && WARRIOR_DUAL_WIELD_BASE_IDS.includes(it.baseId));
      const matchOffhandHandXbow = (slot === 'shield' && activePri === 'valkyrie_ranger' && simulatedMainWeaponIsHandXbow && HAND_XBOW_BASE_IDS.includes(it.baseId));
      if (!matchDirect && !matchOffhandClaw && !matchOffhandWarriorDw && !matchOffhandHandXbow) return false;
      if ((it.ilvl || 1) <= curIlvl) return false;
      if (slot === 'shield') {
        const savedW = Game.equipped.weapon;
        Game.equipped.weapon = simulatedMainItem;
        const okSim = checkCanEquipToTarget(it, slot).ok;
        Game.equipped.weapon = savedW;
        return okSim;
      }
      return checkCanEquipToTarget(it, slot).ok;
    }).sort(compareAutoEquipCandidatesDesc);
    if (cands.length > 0) {
      usedUids.add(cands[0].uid);
      upgradeSlots++;
      if (slot === 'weapon') {
        simulatedMainItem = cands[0];
        simulatedMainWeaponIsClaw = CLAW_BASE_IDS.includes(cands[0].baseId);
        simulatedMainWeaponIsWarriorDw = WARRIOR_DUAL_WIELD_BASE_IDS.includes(cands[0].baseId);
        simulatedMainWeaponIsHandXbow = HAND_XBOW_BASE_IDS.includes(cands[0].baseId);
        if (curIt && !curIt.ethBroken) {
          const canCascadeClaw = activePri === 'shadow_assassin' && simulatedMainWeaponIsClaw && CLAW_BASE_IDS.includes(curIt.baseId);
          const canCascadeWar = activePri === 'zealot_penitent' && (activeDoc === 'A' || curShieldIsWeapon) && simulatedMainWeaponIsWarriorDw && WARRIOR_DUAL_WIELD_BASE_IDS.includes(curIt.baseId);
          const canCascadeXbow = activePri === 'valkyrie_ranger' && simulatedMainWeaponIsHandXbow && HAND_XBOW_BASE_IDS.includes(curIt.baseId);
          if (canCascadeClaw || canCascadeWar || canCascadeXbow) virtualPool.push(curIt);
        }
      }
    }
  }

  // 左右双戒指槽独立择优检测
  const ringIlvls = [
    Game.equipped.ring ? (Game.equipped.ring.ilvl || 1) : 0,
    Game.equipped.ring_2 ? (Game.equipped.ring_2.ilvl || 1) : 0
  ];
  const ringCands = Game.bag.filter(it => {
    if (!it || it.ethBroken || usedUids.has(it.uid)) return false;
    const base = BASES[it.baseId];
    return Boolean(base && base.slot === 'ring' && checkCanEquipToTarget(it, 'ring').ok);
  }).sort(compareAutoEquipCandidatesDesc);

  for (const rc of ringCands) {
    const minIdx = ringIlvls[0] <= ringIlvls[1] ? 0 : 1;
    if ((rc.ilvl || 1) > ringIlvls[minIdx]) {
      ringIlvls[minIdx] = rc.ilvl || 1;
      usedUids.add(rc.uid);
      upgradeSlots++;
    }
  }
  return upgradeSlots;
}

export function autoEquipHigherIlvlFromBag() {
  if (!Game || !Array.isArray(Game.bag) || Game.bag.length === 0) {
    showToast('随身行囊为空，暂无可替换的高等级装备', 'info');
    return { replacedCount: 0, details: [] };
  }
  const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
  const activePri = sl ? (sl.primaryMastery || 'storm_sorcery') : 'storm_sorcery';
  const slotCnMap = {
    weapon: '主武', helm: '头盔', armor: '胸甲', shield: '副手',
    amulet: '项链', belt_eq: '腰带', gloves: '手套', boots: '战靴',
    ring: '左戒①', ring_2: '右戒②'
  };

  const replacedBySlot = {};
  const oldToReturn = [];
  let autoIdentifiedCnt = 0;

  // 最多迭代 3 轮，以便新穿上的 +力量/+敏捷 装备自动解锁行囊内更高门槛装备，并校验脱下旧装后不自锁
  for (let pass = 0; pass < 3; pass++) {
    let changedInPass = false;
    const stdSlots = ['weapon', 'helm', 'armor', 'shield', 'amulet', 'belt_eq', 'gloves', 'boots'];

    for (const slot of stdSlots) {
      const curIt = Game.equipped[slot];
      const curIlvl = curIt ? (curIt.ilvl || 1) : 0;
      const activeDoc = sl?.charBuild?.doctrine === 'B' ? 'B' : 'A';
      const mainWepIsClaw = Boolean(Game.equipped.weapon && CLAW_BASE_IDS.includes(Game.equipped.weapon.baseId));
      const mainWepIsWarriorDw = Boolean(Game.equipped.weapon && WARRIOR_DUAL_WIELD_BASE_IDS.includes(Game.equipped.weapon.baseId));
      const mainWepIsHandXbow = Boolean(Game.equipped.weapon && HAND_XBOW_BASE_IDS.includes(Game.equipped.weapon.baseId));
      const curShieldIsWep = Boolean(curIt && BASES[curIt.baseId]?.slot === 'weapon');

      const cands = Game.bag.filter(it => {
        if (!it || it.ethBroken) return false;
        const base = BASES[it.baseId];
        if (!base || base.slot.startsWith('merc_')) return false;
        const matchDirect = base.slot === slot;
        const matchOffhandClaw = (slot === 'shield' && activePri === 'shadow_assassin' && mainWepIsClaw && CLAW_BASE_IDS.includes(it.baseId));
        const matchOffhandWarriorDw = (slot === 'shield' && activePri === 'zealot_penitent' && (activeDoc === 'A' || curShieldIsWep) && mainWepIsWarriorDw && WARRIOR_DUAL_WIELD_BASE_IDS.includes(it.baseId));
        const matchOffhandHandXbow = (slot === 'shield' && activePri === 'valkyrie_ranger' && mainWepIsHandXbow && HAND_XBOW_BASE_IDS.includes(it.baseId));
        if (!matchDirect && !matchOffhandClaw && !matchOffhandWarriorDw && !matchOffhandHandXbow) return false;
        if ((it.ilvl || 1) <= curIlvl) return false;
        return checkCanEquipToTarget(it, slot).ok;
      }).sort(compareAutoEquipCandidatesDesc);

      for (const best of cands) {
        const bIdx = Game.bag.findIndex(x => x && x.uid === best.uid);
        if (bIdx < 0) continue;
        const wasUnid = !best.identified;
        if (wasUnid) best.identified = true;
        Game.bag.splice(bIdx, 1);
        Game.equipped[slot] = best;

        // 二次自洽校验：防止脱下旧装备损失 +力/+敏 导致新装备自身属性不达标
        if (!checkCanEquipToTarget(best, slot).ok) {
          Game.equipped[slot] = curIt;
          if (wasUnid) best.identified = false;
          Game.bag.splice(bIdx, 0, best);
          continue;
        }
        if (wasUnid) autoIdentifiedCnt++;
        if (slot === 'weapon' && Game.equipped.shield && !checkWeaponOffhandPairCompat(best, Game.equipped.shield, activePri).ok) {
          const evictedOffhand = Game.equipped.shield;
          Game.equipped.shield = null;
          oldToReturn.push(evictedOffhand);
        }
        if (curIt) {
          const canCascadeClaw = slot === 'weapon' && activePri === 'shadow_assassin' && CLAW_BASE_IDS.includes(best.baseId) && CLAW_BASE_IDS.includes(curIt.baseId);
          const curShNow = Game.equipped.shield;
          const shIsWepNow = Boolean(curShNow && BASES[curShNow.baseId]?.slot === 'weapon');
          const canCascadeWar = slot === 'weapon' && activePri === 'zealot_penitent' && (activeDoc === 'A' || shIsWepNow) && WARRIOR_DUAL_WIELD_BASE_IDS.includes(best.baseId) && WARRIOR_DUAL_WIELD_BASE_IDS.includes(curIt.baseId);
          const canCascadeXbow = slot === 'weapon' && activePri === 'valkyrie_ranger' && HAND_XBOW_BASE_IDS.includes(best.baseId) && HAND_XBOW_BASE_IDS.includes(curIt.baseId);
          const shIlvlNow = curShNow ? (curShNow.ilvl || 1) : 0;
          if ((canCascadeClaw || canCascadeWar || canCascadeXbow) && !curIt.ethBroken && (curIt.ilvl || 1) > shIlvlNow) {
            // 双持主副手智能级联：换下的高阶主手武器若优于当前副手双持槽，自动流转至副手槽参与择优！
            Game.bag.push(curIt);
          } else {
            oldToReturn.push(curIt);
          }
        }
        const prevOriginalIlvl = replacedBySlot[slot] ? replacedBySlot[slot].fromIlvl : curIlvl;
        replacedBySlot[slot] = {
          slot,
          slotLabel: slotCnMap[slot] || slot,
          fromIlvl: prevOriginalIlvl,
          toIlvl: best.ilvl || 1,
          itemName: best.displayName,
          uid: best.uid
        };
        changedInPass = true;
        break;
      }
    }

    // 双戒指槽（优先替换当前 iLvl 更低的戒指槽或空戒指槽）
    for (let rStep = 0; rStep < 2; rStep++) {
      const r1 = Game.equipped.ring;
      const r2 = Game.equipped.ring_2;
      const ilvl1 = r1 ? (r1.ilvl || 1) : 0;
      const ilvl2 = r2 ? (r2.ilvl || 1) : 0;
      const targetRingSlot = ilvl1 <= ilvl2 ? 'ring' : 'ring_2';
      const curRing = Game.equipped[targetRingSlot];
      const curRingIlvl = curRing ? (curRing.ilvl || 1) : 0;

      const ringCands = Game.bag.filter(it => {
        if (!it || it.ethBroken) return false;
        const base = BASES[it.baseId];
        if (!base || base.slot !== 'ring') return false;
        if ((it.ilvl || 1) <= curRingIlvl) return false;
        return checkCanEquipToTarget(it, targetRingSlot).ok;
      }).sort(compareAutoEquipCandidatesDesc);

      let equippedRingThisStep = false;
      for (const bestR of ringCands) {
        const bIdx = Game.bag.findIndex(x => x && x.uid === bestR.uid);
        if (bIdx < 0) continue;
        const wasUnid = !bestR.identified;
        if (wasUnid) bestR.identified = true;
        Game.bag.splice(bIdx, 1);
        Game.equipped[targetRingSlot] = bestR;
        if (!checkCanEquipToTarget(bestR, targetRingSlot).ok) {
          Game.equipped[targetRingSlot] = curRing;
          if (wasUnid) bestR.identified = false;
          Game.bag.splice(bIdx, 0, bestR);
          continue;
        }
        if (wasUnid) autoIdentifiedCnt++;
        if (curRing) oldToReturn.push(curRing);
        const prevOrigRingIlvl = replacedBySlot[targetRingSlot] ? replacedBySlot[targetRingSlot].fromIlvl : curRingIlvl;
        replacedBySlot[targetRingSlot] = {
          slot: targetRingSlot,
          slotLabel: slotCnMap[targetRingSlot],
          fromIlvl: prevOrigRingIlvl,
          toIlvl: bestR.ilvl || 1,
          itemName: bestR.displayName,
          uid: bestR.uid
        };
        changedInPass = true;
        equippedRingThisStep = true;
        break;
      }
      if (!equippedRingThisStep) break;
    }

    if (!changedInPass) break;
  }

  const details = Object.values<any>(replacedBySlot);
  if (details.length === 0) {
    const hasHigherButLockedReq = Game.bag.some(it => {
      if (!it || it.ethBroken) return false;
      const base = BASES[it.baseId];
      if (!base || base.slot.startsWith('merc_')) return false;
      const cur = base.slot === 'ring'
        ? ((Game.equipped.ring && Game.equipped.ring_2)
          ? ((Game.equipped.ring.ilvl || 1) <= (Game.equipped.ring_2.ilvl || 1) ? Game.equipped.ring : Game.equipped.ring_2)
          : null)
        : Game.equipped[base.slot];
      const curLv = cur ? (cur.ilvl || 1) : 0;
      return (it.ilvl || 1) > curLv && !checkCanEquipToTarget(it, base.slot).ok;
    });
    showToast(
      hasHigherButLockedReq
        ? '行囊内虽有更高 iLvl 装备，但受角色等级、力敏或职业限制暂不可穿戴'
        : '随身行囊内没有物品等级(iLvl)高于当前穿戴且可装备的物品',
      'info'
    );
    refreshAutoEquipButtonsUI();
    return { replacedCount: 0, details: [] };
  }

  // 将替换下来的旧装备安全送回公共大箱子（营地/路点）或随身行囊（裂隙内）
  for (const prevIt of oldToReturn) {
    returnReplacedGearToSafeContainer(prevIt);
  }
  Game.selectedItemUid = details[details.length - 1].uid;
  syncLiveVitalsToAggregatedCaps();
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    ChronicleRuntime.rebalanceDualSatchel();
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  SoundFx.socketClink();
  const summaryStr = details.map(d => `${d.slotLabel}(${d.fromIlvl > 0 ? `iLvl${d.fromIlvl}` : '空'}→iLvl${d.toIlvl})`).join(' · ');
  const idTag = autoIdentifiedCnt > 0 ? `（凯恩自动免费辨识 ${autoIdentifiedCnt} 件）` : '';
  pushLog(`⚡ 一键换装：已自动替换 ${details.length} 个部位${idTag} — ${summaryStr}`, 'text-emerald-300 font-semibold');
  showToast(`⚡ 一键换装完成：替换 ${details.length} 个部位 [${summaryStr}]`, 'gold');
  renderAll();
  return { replacedCount: details.length, details };
}

// 赫拉迪姆方块「暗金 / 亮金 / 绿装 / 手工橙装 → 精华级底材升阶表」(18# Ko + 21# Pul + 5 铁匠碎块)
// v52：统一完整的「普通 → 扩展 → 精华」两段底材升阶链（修复单次 baseUpgraded 锁死 Bug）
// 一阶（普通 → 扩展）：8# 拉尔 (Ral) + 10# 书尔 (Thul) + 3 铁匠碎块
// 二阶（扩展 → 精华）：18# 科 (Ko) + 21# 普尔 (Pul) + 5 铁匠碎块

export function getBaseUpgradeRecipeSpec(item) {
  if (!item || !item.identified || item.corrupted) return null;
  if (!['unique', 'rare', 'crafted', 'set'].includes(item.quality)) return null;
  const step = BASE_TIER_UPGRADE_CHAIN[item.baseId];
  if (!step || !BASES[step.to]) return null;
  const isStage1 = step.stage === 1;
  const r1 = isStage1 ? 'rune_08_ral' : 'rune_18_ko';
  const r2 = isStage1 ? 'rune_10_thul' : 'rune_21_pul';
  const r1Name = isStage1 ? '8#拉尔' : '18#科';
  const r2Name = isStage1 ? '10#书尔' : '21#普尔';
  const shards = isStage1 ? 3 : 5;
  const canAfford = (Game.drawer.runes[r1] || 0) >= 1 && (Game.drawer.runes[r2] || 0) >= 1 && (Game.drawer.materials.blacksmith_shard || 0) >= shards;
  return {
    to: step.to,
    stage: step.stage,
    stageTag: isStage1 ? '一阶:普通→扩展' : '二阶:扩展→精华',
    btnLabel: isStage1 ? '晋升扩展底材' : '晋升精华底材',
    r1, r2, r1Name, r2Name, shards, canAfford
  };
}

export function getEligibleEliteUpgradeBaseId(item) {
  const spec = getBaseUpgradeRecipeSpec(item);
  return spec ? spec.to : null;
}

export function upgradeItemBaseToElite(itemUid) {
  const found = findItemAnywhere(itemUid);
  if (!found) return false;
  const item = found.item;
  const spec = getBaseUpgradeRecipeSpec(item);
  if (!spec || !BASES[spec.to]) {
    showToast('该装备已达最高精华级底材或不支持方块底材升阶', 'warn');
    return false;
  }
  if (!spec.canAfford) {
    showToast(`底材升阶（${spec.stageTag}）材料不足：需要 ${spec.r1Name} ×1 + ${spec.r2Name} ×1 + 铁匠碎块 ×${spec.shards}`, 'error');
    return false;
  }
  const targetBaseId = spec.to;
  const nextBase = BASES[targetBaseId];
  // 若当前正穿在身上，先预检升阶后的力量/敏捷/等级门槛防止穿在身上卡死
  if (found.loc === 'equipped') {
    const probe = Object.assign({}, item, { baseId: targetBaseId, ilvl: Math.max(item.ilvl || 50, nextBase.qlvl || 50), reqLvlOverride: undefined });
    const chk = checkCanEquipToTarget(probe, found.slot);
    if (!chk.ok) {
      showToast(`防卡手保护：升阶为【${nextBase.name}】后需 Lv.${chk.req.reqLvl}${chk.req.reqStr ? ` / 力${chk.req.reqStr}` : ''}${chk.req.reqDex ? ` / 敏${chk.req.reqDex}` : ''}（当前未达标，请先加点或卸下再升阶）`, 'warn');
      return false;
    }
  }

  const oldBaseName = BASES[item.baseId]?.name || item.baseId;
  const oldMetric = item.defense ? `防御 ${item.defense}` : (item.weaponDamage ? `伤害 ${item.weaponDamage[0]}-${item.weaponDamage[1]}` : oldBaseName);

  Game.drawer.runes[spec.r1] -= 1;
  Game.drawer.runes[spec.r2] -= 1;
  Game.drawer.materials.blacksmith_shard -= spec.shards;

  item.baseId = targetBaseId;
  item.upgradeTierCount = (item.upgradeTierCount || 0) + 1;
  const hasFurtherStep = Boolean(BASE_TIER_UPGRADE_CHAIN[targetBaseId]);
  item.baseUpgraded = !hasFurtherStep;
  item.ilvl = Math.max(item.ilvl || 45, nextBase.qlvl || 45);
  delete item.reqLvlOverride;
  delete item.rawDefRoll;
  if (nextBase.canEth === false && item.ethereal) {
    // 还原暗黑2无形水晶剑 -> 次元之刃 -> 幻化之刃保留无形1.5倍底伤且天生永不磨损的传奇机制！
    item.ethBroken = false;
  }
  item.displayName = item.displayName.replace(/\s*\[★(?:一阶扩展|精华升阶)\]/g, '');
  item.displayName = `${item.displayName} [${hasFurtherStep ? '★一阶扩展' : '★精华升阶'}]`;
  finalizeItemDefenseAndDamage(item);
  syncLiveVitalsToAggregatedCaps();
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();

  const newMetric = item.defense ? `防御 ${item.defense}` : (item.weaponDamage ? `伤害 ${item.weaponDamage[0]}-${item.weaponDamage[1]}` : nextBase.name);
  SoundFx.cubeTransmute();
  pushLog(`⬆【赫拉迪姆底材升阶·${spec.stageTag}】消耗 ${spec.r1Name} + ${spec.r2Name} + ${spec.shards}碎块，将【${item.displayName}】从 ${oldBaseName} 晋升为【${nextBase.name}】(${oldMetric} → ${newMetric})！`, 'q-unique font-bold');
  showToast(`底材升阶成功(${spec.stageTag})！${oldBaseName} → ${nextBase.name} (${oldMetric} → ${newMetric})`, 'gold');
  renderAll();
  return true;
}


// =========================================================================
// v72 背包与赫拉迪姆永久大箱子：五维分类智能整理 & 同款暗金/套装优劣比对与一键去重引擎
// =========================================================================
export const INV_SORT_MODES: Array<{ id: string; label: string; shortLabel: string; desc: string }> = [
  { id: 'slot_category', label: '部位分类聚合 (武→盾→防→饰)', shortLabel: '按部位分类', desc: '按 主手兵刃 → 副手护具 → 头冠/胸甲/手腰靴 → 项链/戒指 分区归类，同部位内按锁定/传奇/LP/孔数精排' },
  { id: 'tier_lp', label: '品质与★LP潜能优先', shortLabel: '按品质/LP', desc: '按 🔒已锁 > 传奇融合/符文之语 > 暗金(LP降序) > 套装 > 手工橙 > 多孔无形底材 > 亮金(FP降序) 排序' },
  { id: 'build_fit', label: '当前角色流派契合度', shortLabel: '按流派契合', desc: '结合当前激活专精的主速度轴(FCR/IAS)、主元素破抗、职业限定与核心词缀动态评分置顶毕业件' },
  { id: 'base_sockets', label: '符语底材 & 孔数镶嵌优先', shortLabel: '按底材/孔数', desc: '将未镶嵌多孔精华底材(4孔/5孔/6孔/3孔)、无形 Ethereal 与超强 Superior 置顶，方便制作符文之语' },
  { id: 'ilvl_desc', label: '物品等级 (iLvl) & 满变降序', shortLabel: '按iLvl降序', desc: '按物品等级 iLvl 从高到低排列，同等级按满变度与潜能排序' },
];

export function getItemSlotCategoryMeta(item: any): { groupKey: string; groupRank: number; subRank: number; title: string } {
  const base = BASES[item?.baseId] || { slot: 'other', subType: '' };
  const sl = base.slot || 'other';
  if (sl === 'weapon' || sl === 'merc_weapon') {
    return { groupKey: 'weapon_main', groupRank: 1, subRank: sl === 'weapon' ? 1 : 2, title: '⚔ 主手兵刃 & 随从长柄' };
  }
  if (sl === 'shield') {
    const sub = base.subType === 'shield' ? 1 : (base.subType === 'quiver' ? 2 : 3);
    return { groupKey: 'offhand', groupRank: 2, subRank: sub, title: '🛡 副手圣盾 · 箭袋 · 魂匣秘器' };
  }
  if (sl === 'helm' || sl === 'merc_helm' || sl === 'armor' || sl === 'merc_armor' || sl === 'gloves' || sl === 'belt_eq' || sl === 'boots') {
    const subMap: Record<string, number> = { helm: 1, merc_helm: 2, armor: 3, merc_armor: 4, gloves: 5, belt_eq: 6, boots: 7 };
    return { groupKey: 'armor_core', groupRank: 3, subRank: subMap[sl] || 8, title: '👑 头冠 · 胸甲 · 护手腰靴防具' };
  }
  if (sl === 'amulet' || sl === 'ring') {
    return { groupKey: 'jewelry', groupRank: 4, subRank: sl === 'amulet' ? 1 : 2, title: '💍 项链 & 戒指秘饰' };
  }
  return { groupKey: 'other', groupRank: 5, subRank: 1, title: '📦 其他圣物藏品' };
}

export function calcItemIntrinsicQualityScore(it: any): number {
  if (!it) return 0;
  let score = (it.ilvl || 1) * 2 + (it.isPerfectRoll ? 350 : 0) + (it.corrupted ? 180 : 0);
  if (it.isLegendaryFused) score += 90000 + (it.legendaryPotential || 0) * 1500;
  else if (it.activeRunewordId) score += 82000 + (it.sockets || 0) * 400;
  else if (it.quality === 'unique') {
    const uDef = UNIQUES.find(u => u.id === it.uniqueId);
    const tierBonus = uDef?.isWt3PinnacleRelic ? 9000 : (uDef?.isMonsterInfrequent ? 6500 : ((uDef?.qlvl || 50) * 60));
    score += 60000 + (it.legendaryPotential || 0) * 2400 + tierBonus;
  } else if (it.quality === 'set') {
    score += 46000 + (it.sockets || 0) * 350;
  } else if (it.quality === 'crafted') {
    score += 38000 + (it.forgingPotential || 0) * 60;
  } else if ((it.quality === 'normal' || it.quality === 'superior') && ((it.sockets || 0) >= 2 || it.ethereal || it.quality === 'superior')) {
    score += 25000 + (it.sockets || 0) * 900 + (it.ethereal ? 1200 : 0) + (it.quality === 'superior' ? 700 : 0);
  } else if (it.quality === 'rare') {
    score += 15000 + (it.forgingPotential || 0) * 55 + ((it.modifiers || []).length * 220);
  } else if (it.quality === 'magic') {
    score += 7000 + (it.sockets || 0) * 500;
  }
  const modMagnitude = (it.modifiers || []).reduce((acc: number, m: any) => acc + Math.abs(Number(m?.value) || 0), 0);
  return score + Math.min(1400, Math.round(modMagnitude * 1.5));
}

export function scoreItemForActiveBuildFit(it: any): number {
  if (!it) return 0;
  const mKey = getActiveMasteryKey();
  const kit = getActiveMasteryKit();
  const dmgProf = getActiveDamageProfile();
  const isIasAxis = Boolean(mKey === 'valkyrie_ranger' || mKey === 'zealot_penitent' || mKey === 'shadow_assassin' || kit.isMartial);
  const allowed = getItemAllowedClasses(it);
  if (allowed && !allowed.includes(mKey)) {
    return -25000 + calcItemIntrinsicQualityScore(it) * 0.15;
  }
  let fit = allowed && allowed.includes(mKey) ? 6500 : 0;
  for (const m of (it.modifiers || [])) {
    const st = m.stat;
    const v = Math.abs(Number(m.value) || 0);
    if (st === 'all_skills' || st === 'teleport_oskill' || st === 'battle_orders_oskill') fit += v * 2200;
    else if (st === 'sorceress_skills' && (mKey === 'storm_sorcery' || mKey === 'horadric_arcanist')) fit += v * 2000;
    else if (st === 'faster_cast_rate') fit += v * (isIasAxis ? 35 : 135);
    else if (st === 'increased_attack_speed') fit += v * (isIasAxis ? 145 : 20);
    else if (st === 'all_resistances') fit += v * 95;
    else if (st.endsWith('_resist')) fit += v * 35;
    else if (st === 'enemy_light_res_pierce' || st === 'conviction_aura_lvl') fit += (dmgProf.elem !== 'phys' ? v * 170 : v * 40);
    else if (st === 'crushing_blow_pct' || st === 'flat_grief_damage' || st === 'fanaticism_aura_lvl') fit += (isIasAxis ? v * 115 : v * 15);
    else if (st === 'crit_deadly_pct') fit += v * 85;
    else if (st === 'damage_reduced_pct') fit += v * 90;
    else if (st === 'summon_pack_power_pct' && (mKey === 'necrotic_artifice' || mKey === 'primal_druid')) fit += v * 95;
    else if (st === 'arcane_overclock_pct' && (mKey === 'horadric_arcanist' || mKey === 'storm_sorcery')) fit += v * 95;
    else if (st === 'blood_fury_mult_pct' && (mKey === 'zealot_penitent' || (mKey === 'primal_druid' && kit.isMartial))) fit += v * 95;
    else if (st === 'pierce_arrow_pct' && mKey === 'valkyrie_ranger') fit += v * 95;
  }
  return fit + calcItemIntrinsicQualityScore(it) * 0.35;
}

export function sortInventoryContainer(container: any[], mode = 'slot_category', isBag = false): string {
  if (!Array.isArray(container) || container.length <= 1) return mode;
  const effMode = INV_SORT_MODES.some(m => m.id === mode) ? mode : 'slot_category';
  container.sort((a, b) => {
    // 随身包保底保险匣钉选优先，锁定装备在非分类模式下置顶（部位分类模式下同部位内锁定置顶）
    if (isBag && Boolean(a?._pinnedLockbox) !== Boolean(b?._pinnedLockbox)) {
      return a?._pinnedLockbox ? -1 : 1;
    }
    if (effMode === 'slot_category') {
      const ca = getItemSlotCategoryMeta(a);
      const cb = getItemSlotCategoryMeta(b);
      if (ca.groupRank !== cb.groupRank) return ca.groupRank - cb.groupRank;
      if (ca.subRank !== cb.subRank) return ca.subRank - cb.subRank;
      if (Boolean(a?.locked) !== Boolean(b?.locked)) return a?.locked ? -1 : 1;
      const qa = calcItemIntrinsicQualityScore(a);
      const qb = calcItemIntrinsicQualityScore(b);
      if (qb !== qa) return qb - qa;
    } else if (effMode === 'build_fit') {
      if (Boolean(a?.locked) !== Boolean(b?.locked)) return a?.locked ? -1 : 1;
      const fa = scoreItemForActiveBuildFit(a);
      const fb = scoreItemForActiveBuildFit(b);
      if (fb !== fa) return fb - fa;
    } else if (effMode === 'base_sockets') {
      const isRawBase = (x: any) => Boolean(x && !x.activeRunewordId && (x.quality === 'normal' || x.quality === 'superior') && (x.sockets || 0) >= 2);
      const ba = isRawBase(a) ? (100000 + (a.sockets || 0) * 5000 + (a.ethereal ? 2000 : 0) + (a.quality === 'superior' ? 1000 : 0) + (BASES[a.baseId]?.qlvl || 1) * 20) : calcItemIntrinsicQualityScore(a) * 0.5;
      const bb = isRawBase(b) ? (100000 + (b.sockets || 0) * 5000 + (b.ethereal ? 2000 : 0) + (b.quality === 'superior' ? 1000 : 0) + (BASES[b.baseId]?.qlvl || 1) * 20) : calcItemIntrinsicQualityScore(b) * 0.5;
      if (bb !== ba) return bb - ba;
    } else if (effMode === 'ilvl_desc') {
      const la = (a?.ilvl || 1) * 10000 + calcItemIntrinsicQualityScore(a) * 0.1;
      const lb = (b?.ilvl || 1) * 10000 + calcItemIntrinsicQualityScore(b) * 0.1;
      if (lb !== la) return lb - la;
    } else {
      // tier_lp
      if (Boolean(a?.locked) !== Boolean(b?.locked)) return a?.locked ? -1 : 1;
      const qa = calcItemIntrinsicQualityScore(a);
      const qb = calcItemIntrinsicQualityScore(b);
      if (qb !== qa) return qb - qa;
    }
    return String(a?.displayName || '').localeCompare(String(b?.displayName || ''), 'zh-CN');
  });
  container.forEach((it, idx) => {
    if (it) it._sortOrder = idx;
  });
  return effMode;
}

export interface DuplicateRelicMeta {
  familyKey: string;
  rank: number;
  total: number;
  isBest: boolean;
  rollScore: number;
  canAutoSalvage: boolean;
}

export function analyzeDuplicateRelics(container: any[]): Map<string, DuplicateRelicMeta> {
  const groups = new Map<string, any[]>();
  for (const it of (container || [])) {
    if (!it || !it.identified) continue;
    let famKey = '';
    if (it.quality === 'unique' && it.uniqueId && !it.activeRunewordId) famKey = `uniq:${it.uniqueId}`;
    else if (it.quality === 'set' && it.setItemId) famKey = `set:${it.setItemId}`;
    if (!famKey) continue;
    const arr = groups.get(famKey) || [];
    arr.push(it);
    groups.set(famKey, arr);
  }
  const scoreCopy = (it: any): number => {
    const usedSoc = getUsedSocketCount(it);
    const modSum = (it.modifiers || []).reduce((s: number, m: any) => s + (Number(m?.value) || 0), 0);
    return (it.isLegendaryFused ? 500000 : 0)
      + (it.corrupted ? 40000 : 0)
      + (it.legendaryPotential || 0) * 15000
      + (it.isPerfectRoll ? 6000 : 0)
      + (it.sockets || 0) * 900
      + usedSoc * 1500
      + (it.ethereal && !it.ethBroken ? 800 : 0)
      + (it.upgradeTierCount || 0) * 1200
      + modSum * 12
      + (it.ilvl || 1);
  };
  const out = new Map<string, DuplicateRelicMeta>();
  for (const [famKey, arr] of groups.entries()) {
    if (arr.length < 2) continue;
    const ranked = [...arr].sort((a, b) => scoreCopy(b) - scoreCopy(a));
    ranked.forEach((it, idx) => {
      const hasSocketedValuables = getUsedSocketCount(it) > 0;
      const canSalv = idx > 0 && !it.locked && !it._inLockbox && !it.isLegendaryFused && !hasSocketedValuables;
      out.set(it.uid, {
        familyKey: famKey,
        rank: idx + 1,
        total: ranked.length,
        isBest: idx === 0,
        rollScore: scoreCopy(it),
        canAutoSalvage: canSalv,
      });
    });
  }
  return out;
}

export function dedupeInferiorRelicsInContainer(targetTab: 'bag' | 'stash' = 'stash'): { salvagedCount: number; autoLockedBest: number; dustGain: number; shardGain: number; emberGain: number; goldGain: number } {
  const container = targetTab === 'bag' ? Game.bag : Game.stash;
  const dupMap = analyzeDuplicateRelics(container);
  let salvagedCount = 0, autoLockedBest = 0, dustGain = 0, shardGain = 0, emberGain = 0, goldGain = 0;
  const kept: any[] = [];
  for (const it of container) {
    const meta = it ? dupMap.get(it.uid) : undefined;
    if (meta && meta.isBest && !it.locked) {
      it.locked = true;
      autoLockedBest += 1;
    }
    if (meta && !meta.isBest && meta.canAutoSalvage) {
      salvagedCount += 1;
      const lp = it.legendaryPotential || 0;
      dustGain += (it.quality === 'unique' ? 8 : 6) + lp * 3;
      shardGain += (it.quality === 'unique' ? 5 : 4) + lp * 2;
      if (it.quality === 'unique' && lp >= 2) emberGain += 1;
      goldGain += 1800 + (it.ilvl || 60) * 45;
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.itemsLedger) {
        delete ChronicleRuntime.itemsLedger[it.uid];
      }
      if (Game.selectedItemUid === it.uid) Game.selectedItemUid = null;
    } else {
      kept.push(it);
    }
  }
  if (salvagedCount > 0 || autoLockedBest > 0) {
    if (targetTab === 'bag') Game.bag = kept;
    else Game.stash = kept;
    Game.drawer.materials.gold = (Game.drawer.materials.gold || 0) + goldGain;
    Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + dustGain;
    Game.drawer.materials.blacksmith_shard = (Game.drawer.materials.blacksmith_shard || 0) + shardGain;
    Game.drawer.materials.eternal_ember = (Game.drawer.materials.eternal_ember || 0) + emberGain;
    if (targetTab === 'bag' && typeof ChronicleRuntime !== 'undefined') {
      ChronicleRuntime.rebalanceDualSatchel();
    }
    sortInventoryContainer(targetTab === 'bag' ? Game.bag : Game.stash, Game.invSortMode || 'slot_category', targetTab === 'bag');
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
      ChronicleRuntime.syncLedgerScopesAndSave();
    }
  }
  return { salvagedCount, autoLockedBest, dustGain, shardGain, emberGain, goldGain };
}
