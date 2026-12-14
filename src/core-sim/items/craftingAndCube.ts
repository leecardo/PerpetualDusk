/**
 * Horadric Crafting (FP Semi-Deterministic Reforge, LP Legendary Fusion, Vaal Worldstone Corruption),
 * Horadric Cube 1d6 Socketing, Caster/Blood Orange Crafting, 10x4 Charm Matrix & Gheed Black-Market Gambling.
 * 100% Zero-DOM Pure TypeScript.
 */
import {
  BASES, RUNES, RUNE_MAP, UNIQUES, SET_ITEMS, SET_FAMILIES, AFFIX_POOL,
  getUniqueGrailRarityTier, getSetGrailRarityTier, rollWeightedUniqueFromPool, rollWeightedSetFromPool,
  CLAW_BASE_IDS, MASTERY_DAMAGE_PROFILES, MASTERY_DEFS, formatStatLine
} from '../data';
import { Game } from '../state';
import { SoundFx, StageBridge, showToast, pushLog, renderAll, renderInventoryView, getUiHooks } from '../ports';
import { randInt, uid, calcAlvl, shuffleArrayUniform } from '../formulas/animBreakpoints';
import {
  syncLiveVitalsToAggregatedCaps, getActiveMasteryKey, getActiveDamageProfile,
  getGrailBonuses, ensureSlotQuestRewards, getItemAllowedClasses
} from '../formulas/statsAndPierce';
import {
  finalizeItemDefenseAndDamage, getUsedSocketCount, createItemFromUnique,
  createItemFromSet, createRareItem, createProceduralMagicItem, isT0DropItem
} from './itemFactory';
import { ChronicleRuntime } from '../combat/chronicleKernel';

export type OwnedItemContainerLoc = 'equipped' | 'bag' | 'stash';

export type FoundItemAnywhereResult =
  | { item: any; loc: 'equipped'; slot: string; idx?: undefined }
  | { item: any; loc: 'bag'; idx: number; slot?: undefined }
  | { item: any; loc: 'stash'; idx: number; slot?: undefined };

export function findItemAnywhere(itemUid: string | null | undefined): FoundItemAnywhereResult | null {
  if (!itemUid) return null;
  for (const slot of Object.keys(Game.equipped)) {
    if (Game.equipped[slot] && Game.equipped[slot].uid === itemUid) {
      return { item: Game.equipped[slot], loc: 'equipped', slot };
    }
  }
  const bIdx = Game.bag.findIndex(x => x && x.uid === itemUid);
  if (bIdx >= 0) return { item: Game.bag[bIdx], loc: 'bag', idx: bIdx };
  const sIdx = Game.stash.findIndex(x => x && x.uid === itemUid);
  if (sIdx >= 0) return { item: Game.stash[sIdx], loc: 'stash', idx: sIdx };
  return null;
}

export function getAllOwnedItems() {
  const list = [];
  for (const [slot, it] of Object.entries(Game.equipped)) {
    if (it) list.push({ item: it, tag: '已穿戴' });
  }
  for (const it of Game.stash) list.push({ item: it, tag: '永久箱' });
  for (const it of Game.bag) list.push({ item: it, tag: '随身包' });
  return list;
}

export function isCraftableRareOrOrange(item) {
  return Boolean(item && (item.quality === 'rare' || item.quality === 'crafted'));
}

// 为手工橙装挑选真实 AFFIX_POOL 随机词缀（确保 FP 半定向洗练与神圣重随 100% 互通！）
export function rollRealAffixesForCrafted(subType, alvl = 90, pfxCount = 2, sfxCount = 2) {
  const pPool = shuffleArrayUniform(AFFIX_POOL.filter(a => a.slot === 'prefix' && a.alvl <= alvl && a.sub.includes(subType)));
  const sPool = shuffleArrayUniform(AFFIX_POOL.filter(a => a.slot === 'suffix' && a.alvl <= alvl && a.sub.includes(subType)));
  const picked = [];
  const usedGroups = new Set();
  for (const a of pPool) {
    if (picked.filter(x => x.slot === 'prefix').length >= pfxCount) break;
    if (!usedGroups.has(a.group)) { usedGroups.add(a.group); picked.push(a); }
  }
  for (const a of sPool) {
    if (picked.filter(x => x.slot === 'suffix').length >= sfxCount) break;
    if (!usedGroups.has(a.group)) { usedGroups.add(a.group); picked.push(a); }
  }
  const affixIds = picked.map(a => a.id);
  const mods = [];
  for (const afx of picked) {
    for (const [st, mn, mx] of afx.mods) mods.push({ stat: st, value: randInt(mn, mx), source: 'affix' });
  }
  return { affixIds, mods };
}

// FP 半定向工艺（全面支持亮金 Rare 与手工橙装 Crafted；橙装自动锁定 crafted_fixed 橙色固有基底词缀！）
export function runFpCraft(itemUid, mode) {
  const found = findItemAnywhere(itemUid);
  if (!found) return;
  const item = found.item;
  if (item.corrupted || !isCraftableRareOrOrange(item) || !item.identified) {
    showToast('仅未腐化且已鉴定的亮金或手工橙色装备可执行锻造潜能工艺', 'error');
    return;
  }
  if ((item.forgingPotential || 0) <= 0) {
    showToast('该装备锻造潜能已归零封盘！', 'warn');
    return;
  }
  const dustCost = mode === 'divine' ? 6 : 10;
  const shardCost = mode === 'divine' ? 1 : 3;
  if (Game.drawer.materials.arcane_dust < dustCost || Game.drawer.materials.blacksmith_shard < shardCost) {
    showToast(`材料不足：需奥术粉尘 ${dustCost} 与铁匠碎块 ${shardCost}`, 'error');
    return;
  }
  Game.drawer.materials.arcane_dust -= dustCost;
  Game.drawer.materials.blacksmith_shard -= shardCost;

  const critFree = Math.random() < 0.18;
  const costFp = critFree ? 0 : Math.min(item.forgingPotential, randInt(5, 11));
  item.forgingPotential -= costFp;

  const base = BASES[item.baseId];
  const isPreservedNonAffix = (m: any) =>
    m && (m.source === 'crafted_fixed' || m.source === 'socketable' || m.source === 'legendary_fused' || m.source === 'worldstone_corrupt');
  const fixedCraftMods = (item.modifiers || []).filter(isPreservedNonAffix);
  // 兼容早期版本未绑定真实 AFFIX_POOL ID 的手工橙装，自动回填真实词缀池 ID
  const validAffixes = (item.affixIds || []).map(id => AFFIX_POOL.find(a => a.id === id)).filter(Boolean);
  if (validAffixes.length === 0 && base) {
    const seeded = rollRealAffixesForCrafted(base.subType, item.alvl || 85, 1, 2);
    item.affixIds = seeded.affixIds;
  }

  if (mode === 'divine') {
    const nextMods = [...fixedCraftMods];
    for (const aid of item.affixIds) {
      const afx = AFFIX_POOL.find(a => a.id === aid);
      if (!afx) continue;
      for (const [st, mn, mx] of afx.mods) nextMods.push({ stat: st, value: randInt(mn, mx), source: 'affix' });
    }
    if (nextMods.length > 0) item.modifiers = nextMods;
  } else {
    const keepSlot = mode === 'lock_prefix' ? 'prefix' : 'suffix';
    const rollSlot = keepSlot === 'prefix' ? 'suffix' : 'prefix';
    const keptAffixes = item.affixIds.map(id => AFFIX_POOL.find(a => a.id === id)).filter(a => a && a.slot === keepSlot);
    const keptGroups = new Set(keptAffixes.map(a => a.group));
    const usedModIndices = new Set();
    const preservedRandomMods = [];
    for (const afx of keptAffixes) {
      for (const [st, mn, mx] of afx.mods) {
        const mIdx = item.modifiers.findIndex((m, idx) => !usedModIndices.has(idx) && !isPreservedNonAffix(m) && m.stat === st);
        if (mIdx >= 0) {
          usedModIndices.add(mIdx);
          preservedRandomMods.push({ stat: st, value: item.modifiers[mIdx].value, source: 'affix' });
        } else {
          preservedRandomMods.push({ stat: st, value: randInt(mn, mx), source: 'affix' });
        }
      }
    }

    const pool = AFFIX_POOL.filter(a => a.slot === rollSlot && a.alvl <= (item.alvl || 85) && a.sub.includes(base.subType) && !keptGroups.has(a.group));
    const shuffled = shuffleArrayUniform(pool).slice(0, 2);
    const newMods = [];
    for (const afx of shuffled) {
      for (const [st, mn, mx] of afx.mods) newMods.push({ stat: st, value: randInt(mn, mx), source: 'affix' });
    }
    item.affixIds = [...keptAffixes.map(a => a.id), ...shuffled.map(a => a.id)];
    item.modifiers = [...fixedCraftMods, ...preservedRandomMods, ...newMods];
  }

  finalizeItemDefenseAndDamage(item);
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
  SoundFx.socketClink();
  showToast(`${critFree ? '【锻造暴击·0潜能消耗】' : `消耗 ${costFp} FP：`}工艺重铸完成（剩余 ${item.forgingPotential} FP）`, critFree ? 'gold' : 'info');
  renderAll();
}

// LP 暗金传奇吞噬融合
export function runLpFusion(hostUid, donorUid) {
  const hFound = findItemAnywhere(hostUid);
  const dFound = findItemAnywhere(donorUid);
  if (!hFound || !dFound || hostUid === donorUid) {
    showToast('请分别选择带 LP 潜能的暗金宿主与同部位亮金祭品', 'error');
    return;
  }
  const host = hFound.item;
  const donor = dFound.item;
  if (host.quality !== 'unique' || !host.identified || (host.legendaryPotential || 0) <= 0 || host.isLegendaryFused) {
    showToast('宿主必须是已鉴定、带 LP 潜能且尚未融合过的暗金装备', 'error');
    return;
  }
  if (donor.locked) {
    showToast('该亮金祭品已开启【🔒圣物锁】保护！如需作为 LP 融合祭品吞噬，请先解锁', 'warn');
    return;
  }
  if (donor.locked) {
    showToast('该亮金/手工橙装祭品已开启【🔒圣物锁】保护！如需作为融合祭品吞噬，请先解锁', 'warn');
    return;
  }
  if (!isCraftableRareOrOrange(donor) || !donor.identified || dFound.loc === 'equipped') {
    showToast('祭品必须是背包/仓库内已鉴定且未穿戴的亮金或手工橙色装备', 'error');
    return;
  }
  if (BASES[host.baseId].slot !== BASES[donor.baseId].slot) {
    showToast('宿主暗金与亮金祭品必须属于相同穿戴部位！', 'error');
    return;
  }
  if (Game.drawer.materials.eternal_ember < 1) {
    showToast('缺少【永恒余烬】（讨伐世界之石大殿巴尔获取）', 'error');
    return;
  }

  Game.drawer.materials.eternal_ember -= 1;
  const pool = [...donor.modifiers];
  const count = Math.min(host.legendaryPotential, pool.length);
  for (let i = 0; i < count; i++) {
    const idx = randInt(0, pool.length - 1);
    const picked = pool.splice(idx, 1)[0];
    host.modifiers.push({ stat: picked.stat, value: picked.value, source: 'legendary_fused' });
  }
  host.isLegendaryFused = true;
  host.displayName = '传奇·' + host.displayName;
  finalizeItemDefenseAndDamage(host);

  // 销毁被吞噬的亮金祭品并同步清理账本与落盘
  if (dFound.loc === 'bag') {
    Game.bag.splice(dFound.idx, 1);
    if (typeof ChronicleRuntime !== 'undefined' && typeof ChronicleRuntime.rebalanceDualSatchel === 'function') {
      ChronicleRuntime.rebalanceDualSatchel();
    }
  } else if (dFound.loc === 'stash') {
    Game.stash.splice(dFound.idx, 1);
  }
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
    delete ChronicleRuntime.itemsLedger[donor.uid];
    ChronicleRuntime.syncLedgerScopesAndSave();
  }
  Game.wsSelectedDonorUid = null;

  SoundFx.forgeAwakenChord();
  if (true) {
    getUiHooks().triggerForgeCeremony({
      kind: 'fused',
      title: host.displayName,
      subtitle: `吞噬【${donor.displayName}】· 永久铭刻 ${count} 条紫色传奇词缀`
    });
  }
  pushLog(`永恒祭坛轰鸣：【${host.displayName}】吞噬了【${donor.displayName}】，永久继承 ${count} 条紫色传奇词缀！`, 'q-fused font-bold');
  showToast(`永恒融合成功！继承了 ${count} 条传奇词条！`, 'gold');
  renderAll();
}

// 世界之石腐化祭坛（Vaal 四分支，含🔒圣物防砖化保护）
export function corruptWithWorldstone(itemUid) {
  return runWorldstoneCorrupt(itemUid);
}

export function runWorldstoneCorrupt(itemUid) {
  const found = findItemAnywhere(itemUid);
  if (!found) return;
  const item = found.item;
  if (item.locked) {
    showToast('该装备已开启【🔒圣物锁】防砖化保护！如需承担 24% 砖化风险执行瓦尔腐化，请先点击解锁', 'warn');
    return;
  }
  if (item.corrupted || !item.identified) {
    showToast('仅已鉴定且未腐化的装备可投入世界之石祭坛', 'error');
    return;
  }
  if (Game.drawer.materials.worldstone_shard < 1) {
    showToast('缺少【世界之石碎片】（刷恐怖地带精英掉落）', 'error');
    return;
  }
  Game.drawer.materials.worldstone_shard -= 1;
  item.corrupted = true;
  item.forgingPotential = 0;

  const r = Math.random();
  const base = BASES[item.baseId];

  if (r < 0.28) {
    const isMartialWep = (base.slot === 'weapon' || base.slot === 'merc_weapon') && ['sword', 'mace', 'bow', 'polearm', 'spear'].includes(base.subType);
    const isCasterWep = (base.slot === 'weapon' || base.slot === 'merc_weapon') && !isMartialWep;
    const isGloveBootBelt = base.slot === 'gloves' || base.slot === 'boots' || base.slot === 'belt_eq';
    const isJewelry = base.slot === 'amulet' || base.slot === 'ring';
    const implicits = isMartialWep
      ? [
          ['increased_attack_speed', 20, '+20% 攻击速度 (IAS)'],
          ['crushing_blow_pct', 15, '+15% 压碎性打击 (CB)'],
          ['enhanced_damage_pct', 45, '+45% 增强伤害 (ED)'],
          ['crit_deadly_pct', 16, '+16% 致命暴击率'],
          ...((item.ilvl || 1) >= 55 ? [['indestructible', 1, '永不磨损 (无形神恩)']] : [])
        ]
      : isCasterWep
      ? [
          ['all_skills', 1, '+1 所有技能'],
          ['faster_cast_rate', 15, '+15% 快速施法速度'],
          ['enemy_light_res_pierce', 10, '-10% 敌方抗性穿透'],
          ['keystone_synergy_pct', 16, '+16% 双专精基石谐振']
        ]
      : isGloveBootBelt
      ? [
          ['increased_attack_speed', 15, '+15% 攻击速度 (IAS)'],
          ['faster_cast_rate', 10, '+10% 快速施法速度'],
          ['faster_run_walk', 20, '+20% 高跑冲锋机动'],
          ['crushing_blow_pct', 10, '+10% 压碎性打击 (CB)'],
          ['cannot_be_frozen', 1, '无法冰冻']
        ]
      : isJewelry
      ? [
          ['all_skills', 1, '+1 所有技能'],
          ['faster_cast_rate', 10, '+10% 快速施法速度'],
          ['all_resistances', 12, '+12% 所有抗性'],
          ['cannot_be_frozen', 1, '无法冰冻']
        ]
      : [
          ['all_skills', 1, '+1 所有技能'],
          ['damage_reduced_pct', 8, '+8% 物理伤害减少'],
          ['max_light_res_cap_bonus', 5, '+5% 最大抗性上限'],
          ['cannot_be_frozen', 1, '无法冰冻']
        ];
    const [st, val, tag] = implicits[randInt(0, implicits.length - 1)];
    item.modifiers.push({ stat: st, value: val, source: 'worldstone_corrupt' });
    item.corruptionTag = `腐化神恩: ${tag}`;
    finalizeItemDefenseAndDamage(item);
    SoundFx.corruptSlam(false);
    if (true) {
      getUiHooks().triggerForgeCeremony({
        kind: 'corrupt',
        title: item.displayName,
        subtitle: `世界之石神恩觉醒 · ${tag}`
      });
    }
    pushLog(`世界之石红光冲天！【${item.displayName}】觉醒腐化基底（${tag}）！`, 'q-corrupt font-bold');
    showToast(`腐化大成功！额外获得神级基底：${tag}`, 'gold');
  } else if (r < 0.52) {
    if (!item.activeRunewordId && base.maxSoc > item.sockets) {
      item.sockets = base.maxSoc;
      item.corruptionTag = `腐化满孔 (${base.maxSoc}孔)`;
      SoundFx.corruptSlam(false);
      if (true) {
        getUiHooks().triggerForgeCeremony({ kind: 'corrupt', title: item.displayName, subtitle: `世界之石贯穿 · 直接洞开满额 ${base.maxSoc} 孔` });
      }
      pushLog(`世界之石贯穿结构！【${item.displayName}】直接洞开满额 ${base.maxSoc} 孔！`, 'q-corrupt font-bold');
      showToast(`腐化贯穿结构：装备直接获得满额 ${base.maxSoc} 孔！`, 'gold');
    } else {
      item.modifiers.push({ stat: 'all_resistances', value: 15, source: 'worldstone_corrupt' });
      item.corruptionTag = '腐化棱镜: +15% 所有抗性';
      SoundFx.corruptSlam(false);
      if (true) {
        getUiHooks().triggerForgeCeremony({ kind: 'corrupt', title: item.displayName, subtitle: '世界之石棱镜共鸣 · +15% 所有抗性' });
      }
      pushLog(`世界之石棱镜共鸣！【${item.displayName}】追加腐化基底（+15% 所有抗性）！`, 'q-corrupt font-bold');
      showToast('腐化共鸣：额外追加 +15% 所有抗性基底！', 'gold');
    }
  } else if (r < 0.76) {
    if (item.modifiers.length > 0) {
      const targetMod = item.modifiers[randInt(0, item.modifiers.length - 1)];
      targetMod.value += Math.max(1, Math.ceil(targetMod.value * 0.25));
    }
    item.corruptionTag = '腐化超载 (+25%突破上限)';
    finalizeItemDefenseAndDamage(item);
    SoundFx.corruptSlam(false);
    if (true) {
      getUiHooks().triggerForgeCeremony({ kind: 'corrupt', title: item.displayName, subtitle: '世界之石词缀超载 · 核心词缀突破上限 +25%' });
    }
    pushLog(`世界之石词缀超载！【${item.displayName}】核心词缀突破上限提升 25%！`, 'q-corrupt font-bold');
    showToast('腐化超载：一条核心词缀突破原版上限提升 25%！', 'info');
  } else {
    // 24% 惨遭砖化！
    const brick = createRareItem(item.baseId, item.ilvl, true, 3);
    item.quality = 'rare';
    item.uniqueId = null;
    item.setItemId = null;
    item.activeRunewordId = null;
    item.legendaryPotential = 0;
    item.isLegendaryFused = false;
    item.sockets = 0;
    item.socketedRunes = [];
    item.socketedJewels = [];
    item.socketedJewelMetas = {};
    item.displayName = '崩坏之 ' + base.name;
    item.affixIds = brick.affixIds;
    item.modifiers = brick.modifiers;
    item.corruptionTag = '腐化砖化 (崩解为亮金)';
    finalizeItemDefenseAndDamage(item);
    SoundFx.corruptSlam(true);
    pushLog(`祭坛剧烈坍缩……你的装备惨遭【砖化】，崩解成了随机亮金【${item.displayName}】！`, 'text-red-500 font-bold');
    showToast('祭坛坍缩！装备不幸砖化退化成了随机黄装……', 'error');
  }
  if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
  renderAll();
}

export const Stage6Runtime: any = {
  carriesCubeInBag: true,
  placedCharms: [],   // [{ charm, col, row }]
  reserveCharms: [],  // 备用护身符匣（不占 10x4 背包，不生效）
  lastCraftedAmulet: null,

  buildDefaultPlacedCharmsForSlot(sl) {
    const isPure = !sl || (sl.seasonId || 'standard').startsWith('pioneer') || (sl.level || 85) < 70;
    if (isPure) {
      // 纯净零遗产 Lv.1 开荒：背包无预设暗金火炬/毁灭/破免板，真正白手起家通过战斗与粉尘鉴定收集！
      return [];
    }
    const mName = (typeof MASTERY_DEFS !== 'undefined' && MASTERY_DEFS[sl.primaryMastery]) ? MASTERY_DEFS[sl.primaryMastery].name : '专精';
    const list: any[] = [
      {
        col: 1, row: 0,
        charm: { uid: `ch_sk1_${sl.slotId}`, name: `${mName}技能肉板 #1`, short: '技能GC', w: 1, h: 3, color: 'bg-amber-950/80 border-amber-500/70 text-amber-200', stats: { skills: 1, life: 41 }, desc: `1×3 超大板：+1 ${mName}技能，+41 生命` }
      },
      {
        col: 2, row: 0,
        charm: { uid: `ch_gheed_${sl.slotId}`, name: '基德的财运', short: '基德GC', w: 1, h: 3, color: 'bg-yellow-950/80 border-yellow-500/80 text-yellow-200', uniqueGroup: 'gheed', stats: { mf: 38 }, desc: '1×3 唯一暗金大板：+38% 寻魔率(MF)' }
      },
      {
        col: 0, row: 3,
        charm: { uid: `ch_sc_res_${sl.slotId}`, name: '闪烁之棕小符(20/5)', short: '20/5', w: 1, h: 1, color: 'bg-emerald-950/80 border-emerald-500/70 text-emerald-200', stats: { life: 20, allRes: 5 }, desc: '1×1 小符：+20 生命，+5% 全抗' }
      }
    ];
    if (sl.sunderEnabled) {
      const pri = sl.primaryMastery || 'storm_sorcery';
      const sType = (pri === 'zealot_penitent' || pri === 'valkyrie_ranger' || pri === 'primal_druid') ? 'phys'
        : ((pri === 'holy_crusader' || pri === 'necrotic_artifice') ? 'magic' : 'elem');
      const sTitle = sType === 'phys' ? '碎骨裂隙(破物免大板)' : (sType === 'magic' ? '破魔裂隙(破魔免大板)' : '破空裂隙(破元免大板)');
      list.unshift({
        col: 0, row: 0,
        charm: { uid: `ch_sunder_${sl.slotId}`, name: sTitle, short: '破免GC', w: 1, h: 3, color: 'bg-red-950/90 border-red-500 text-red-200', uniqueGroup: 'sunder', sunderType: sType, locked: true, stats: { sunderLight: true }, desc: '1×3 唯一破免超大板：破除怪物免疫锁95%，自身对应抗性-70%（同系唯一）' }
      });
    }
    if (sl.slotId === 'slot_sc_1') {
      list.push(
        {
          col: 3, row: 0,
          charm: { uid: 'ch_torch', name: '地狱火炬 (Torch)', short: '火炬LC', w: 1, h: 2, color: 'bg-orange-950/90 border-orange-400 text-orange-200', uniqueGroup: 'torch', stats: { skills: 3, allRes: 18 }, desc: '1×2 唯一红门大符：+3 职业技能，+18% 全抗' }
        },
        {
          col: 3, row: 2,
          charm: { uid: 'ch_anni', name: '毁灭小符 (Anni)', short: '毁灭SC', w: 1, h: 1, color: 'bg-purple-950/90 border-purple-400 text-purple-200', uniqueGroup: 'anni', stats: { allSkills: 1, allRes: 18 }, desc: '1×1 唯一地表魔君小符：+1 所有技能，+18% 全抗' }
        }
      );
    }
    return list;
  },

  buildDefaultReserveCharmsForRealm(realmObj) {
    if (!realmObj || (realmObj.realmKey || '').includes('pioneer')) return [];
    return [
      { uid: 'ch_sk2', name: '专精技能肉板 #2 (+1技/+39命)', short: '技能GC', w: 1, h: 3, color: 'bg-amber-950/80 border-amber-500/70 text-amber-200', stats: { skills: 1, life: 39 }, desc: '1×3 超大板：+1 主专精技能，+39 生命' },
      { uid: 'ch_sk3', name: '机运大板 (+1技/+12%FHR)', short: 'FHR大板', w: 1, h: 3, color: 'bg-amber-950/80 border-amber-500/70 text-amber-200', stats: { skills: 1, fhr: 12 }, desc: '1×3 超大板：+1 主专精技能，+12% FHR' },
      { uid: 'ch_sc_mf', name: '好运小符 (+7%MF/+11%电抗)', short: '7MF/电', w: 1, h: 1, color: 'bg-teal-950/80 border-teal-500/70 text-teal-200', stats: { mf: 7, lightRes: 11 }, desc: '1×1 小符：+7% MF，+11% 电抗' }
    ];
  },

  restoreCharmStateForSlot(sl, realmObj) {
    if (!sl.charmState) {
      sl.charmState = {
        carriesCubeInBag: true,
        placedCharms: this.buildDefaultPlacedCharmsForSlot(sl)
      };
    }
    if (!Array.isArray(realmObj.reserveCharms)) {
      realmObj.reserveCharms = this.buildDefaultReserveCharmsForRealm(realmObj);
    }
    this.carriesCubeInBag = sl.charmState.carriesCubeInBag !== false;
    this.placedCharms = JSON.parse(JSON.stringify(sl.charmState.placedCharms || []));
    this.reserveCharms = JSON.parse(JSON.stringify(realmObj.reserveCharms || []));
    const cleanedDups = this.sanitizeAndDedupeSunderCharms(true);
    if (cleanedDups > 0 && realmObj) {
      realmObj.reserveCharms = JSON.parse(JSON.stringify(this.reserveCharms));
      if (realmObj.materials) {
        realmObj.materials.arcane_dust = (realmObj.materials.arcane_dust || 0) + cleanedDups * 12;
        realmObj.materials.blacksmith_shard = (realmObj.materials.blacksmith_shard || 0) + cleanedDups * 2;
      }
    }
    getUiHooks().syncCarryCubeCheckboxUI(this.carriesCubeInBag);
  },

  resolveSunderCharmType(ch: any): 'phys' | 'magic' | 'elem' | null {
    if (!ch) return null;
    const isSunder = ch.uniqueGroup === 'sunder' || (ch.stats && ch.stats.sunderLight);
    if (!isSunder) return null;
    if (ch.sunderType === 'phys' || ch.sunderType === 'magic' || ch.sunderType === 'elem') return ch.sunderType;
    const nm = String(ch.name || '');
    if (nm.includes('碎骨') || nm.includes('物免')) return 'phys';
    if (nm.includes('破魔') || nm.includes('魔免')) return 'magic';
    return 'elem';
  },

  sanitizeAndDedupeSunderCharms(silent = true): number {
    const seenSunderTypes = new Set<string>();
    for (const p of (this.placedCharms || [])) {
      if (!p || !p.charm) continue;
      const st = this.resolveSunderCharmType(p.charm);
      if (st) {
        p.charm.sunderType = st;
        seenSunderTypes.add(st);
      }
    }

    const keptReserve: any[] = [];
    let removedDupSunders = 0;
    for (const ch of (this.reserveCharms || [])) {
      if (!ch) continue;
      const st = this.resolveSunderCharmType(ch);
      if (st) {
        ch.sunderType = st;
        if (seenSunderTypes.has(st)) {
          removedDupSunders += 1;
          continue;
        }
        seenSunderTypes.add(st);
      }
      keptReserve.push(ch);
    }
    if (removedDupSunders > 0) {
      this.reserveCharms = keptReserve;
      if (Game?.drawer?.materials) {
        Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + removedDupSunders * 12;
        Game.drawer.materials.blacksmith_shard = (Game.drawer.materials.blacksmith_shard || 0) + removedDupSunders * 2;
      }
      if (!silent) {
        showToast(`已自动合并清理 ${removedDupSunders} 块重复同系破免大板 → 返还奥术粉尘 +${removedDupSunders * 12} / 铁匠碎块 +${removedDupSunders * 2}`, 'gold');
      }
    }
    return removedDupSunders;
  },

  hasPlacedSunderCharm() {
    return this.placedCharms.some(p => p.charm && (p.charm.uniqueGroup === 'sunder' || (p.charm.stats && p.charm.stats.sunderLight)));
  },

  ownsSunderCharmOfType(sunderType: 'phys' | 'magic' | 'elem'): boolean {
    if (this.placedCharms.some(p => this.resolveSunderCharmType(p?.charm) === sunderType)) return true;
    if (this.reserveCharms.some(c => this.resolveSunderCharmType(c) === sunderType)) return true;
    return false;
  },

  ownsAnySunderCharm() {
    return this.hasPlacedSunderCharm() || this.reserveCharms.some(c => c.uniqueGroup === 'sunder' || (c.stats && c.stats.sunderLight));
  },

  hasPlacedGheedCharm() {
    return this.placedCharms.some(p => p.charm && p.charm.uniqueGroup === 'gheed');
  },

  ownsAnyAnnihilus() {
    return this.placedCharms.some(p => p.charm && p.charm.uniqueGroup === 'anni')
      || this.reserveCharms.some(c => c && c.uniqueGroup === 'anni');
  },

  ownsAnyReaperCharm() {
    return this.placedCharms.some(p => p.charm && p.charm.uniqueGroup === 'reaper')
      || this.reserveCharms.some(c => c && c.uniqueGroup === 'reaper');
  },

  grantSunderCharmDrop() {
    const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
    const pri = sl ? sl.primaryMastery : 'storm_sorcery';
    const preferredType: 'phys' | 'magic' | 'elem' = (pri === 'zealot_penitent' || pri === 'valkyrie_ranger' || pri === 'primal_druid') ? 'phys'
      : ((pri === 'holy_crusader' || pri === 'necrotic_artifice') ? 'magic' : 'elem');
    const candidateOrder: Array<'phys' | 'magic' | 'elem'> = [
      preferredType,
      ...(['elem', 'phys', 'magic'] as Array<'phys' | 'magic' | 'elem'>).filter(t => t !== preferredType)
    ];
    const targetType = candidateOrder.find(t => !this.ownsSunderCharmOfType(t)) || null;
    if (!targetType) {
      // 同域三系破免大板均已齐全：严格执行同类型破免板唯一，直接结晶转化为粉尘与碎块，绝不塞入重复死板！
      Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + 12;
      Game.drawer.materials.blacksmith_shard = (Game.drawer.materials.blacksmith_shard || 0) + 2;
      if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
      pushLog(`🔥【破免裂隙共鸣结晶】同域三系唯一破免大板均已收集完毕，溢出裂隙自动凝练为【奥术粉尘 +12 · 铁匠碎块 +2】！`, 'text-amber-300');
      return null;
    }
    const title = targetType === 'phys' ? '碎骨裂隙(破物免大板)' : (targetType === 'magic' ? '破魔裂隙(破魔免大板)' : '破空裂隙(破元免大板)');
    const penDesc = targetType === 'phys' ? '自身物免-12%' : (targetType === 'magic' ? '自身对应抗性-50%~70%' : '自身本系抗性-70%');
    const newCharm = {
      uid: uid('ch_sunder'),
      name: title,
      short: '破免GC',
      w: 1,
      h: 3,
      color: 'bg-red-950/90 border-red-500 text-red-200',
      uniqueGroup: 'sunder',
      sunderType: targetType,
      locked: !this.ownsAnySunderCharm(),
      stats: { sunderLight: true },
      desc: `1×3 恐怖地带唯一破免超大板（同类型唯一）：破除怪物免疫锁95%，${penDesc}`
    };
    this.reserveCharms.unshift(newCharm);
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    SoundFx.uniqueDrop();
    pushLog(`🔥【地狱破免圣物降临】讨伐精英掉落了唯一【${title}】！已存入 10×4 备用护身符匣，点击即可置入背包激活破免！`, 'q-corrupt font-bold');
    showToast(`地狱掉落【${title}】！可在行囊护身符矩阵置入激活`, 'gold');
    return newCharm;
  },

  tryActivateSunderFromOwned() {
    if (this.hasPlacedSunderCharm()) return true;
    const rCharm = this.reserveCharms.find(c => c.uniqueGroup === 'sunder' || (c.stats && c.stats.sunderLight));
    if (!rCharm) return false;
    this.autoPlaceFromReserve(rCharm.uid);
    return this.hasPlacedSunderCharm();
  },

  deactivatePlacedSunderToReserve() {
    const idx = this.placedCharms.findIndex(p => p.charm && (p.charm.uniqueGroup === 'sunder' || (p.charm.stats && p.charm.stats.sunderLight)));
    if (idx >= 0) {
      const [removed] = this.placedCharms.splice(idx, 1);
      this.reserveCharms.unshift(removed.charm);
      Game.sunderEnabled = false;
      if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
    }
  },

  initDefaultCharms() {
    if (this.placedCharms.length > 0 || this.reserveCharms.length > 0) return;
    this.placedCharms = [
      {
        col: 0, row: 0,
        charm: { uid: 'ch_sunder', name: '破空裂隙(破电免板)', short: '破免GC', w: 1, h: 3, color: 'bg-red-950/90 border-red-500 text-red-200', uniqueGroup: 'sunder', stats: { sunderLight: true }, desc: '1×3 超大板：破除怪物电免锁95%，自身电抗-72%' }
      },
      {
        col: 1, row: 0,
        charm: { uid: 'ch_sk1', name: '雷电技能肉板 #1', short: '技能GC', w: 1, h: 3, color: 'bg-amber-950/80 border-amber-500/70 text-amber-200', stats: { skills: 1, life: 42 }, desc: '1×3 超大板：+1 主专精技能，+42 生命' }
      },
      {
        col: 2, row: 0,
        charm: { uid: 'ch_gheed', name: '基德的财运', short: '基德GC', w: 1, h: 3, color: 'bg-yellow-950/80 border-yellow-500/80 text-yellow-200', uniqueGroup: 'gheed', stats: { mf: 40 }, desc: '1×3 唯一暗金大板：+40% 寻魔率(MF)' }
      },
      {
        col: 3, row: 0,
        charm: { uid: 'ch_torch', name: '地狱火炬 (Torch)', short: '火炬LC', w: 1, h: 2, color: 'bg-orange-950/90 border-orange-400 text-orange-200', uniqueGroup: 'torch', stats: { skills: 3, allRes: 18 }, desc: '1×2 唯一红门大符：+3 职业技能，+18% 全抗' }
      },
      {
        col: 3, row: 2,
        charm: { uid: 'ch_anni', name: '毁灭小符 (Anni)', short: '毁灭SC', w: 1, h: 1, color: 'bg-purple-950/90 border-purple-400 text-purple-200', uniqueGroup: 'anni', stats: { allSkills: 1, allRes: 18 }, desc: '1×1 唯一地表魔君小符：+1 所有技能，+18% 全抗' }
      },
      {
        col: 0, row: 3,
        charm: { uid: 'ch_sc_res1', name: '闪烁之棕小符(20/5)', short: '20/5', w: 1, h: 1, color: 'bg-emerald-950/80 border-emerald-500/70 text-emerald-200', stats: { life: 20, allRes: 5 }, desc: '1×1 小符：+20 生命，+5% 全抗' }
      },
      {
        col: 1, row: 3,
        charm: { uid: 'ch_sc_fhr', name: '平衡之琥珀小符', short: 'FHR/抗', w: 1, h: 1, color: 'bg-sky-950/80 border-sky-500/70 text-sky-200', stats: { fhr: 5, lightRes: 11 }, desc: '1×1 小符：+5% FHR，+11% 电抗' }
      }
    ];
    this.reserveCharms = [
      { uid: 'ch_sk2', name: '雷电技能肉板 #2 (+1技/+39命)', short: '技能GC', w: 1, h: 3, color: 'bg-amber-950/80 border-amber-500/70 text-amber-200', stats: { skills: 1, life: 39 }, desc: '1×3 超大板：+1 主专精技能，+39 生命' },
      { uid: 'ch_sk3', name: '机运大板 (+1技/+12%FHR)', short: 'FHR大板', w: 1, h: 3, color: 'bg-amber-950/80 border-amber-500/70 text-amber-200', stats: { skills: 1, fhr: 12 }, desc: '1×3 超大板：+1 主专精技能，+12% FHR' },
      { uid: 'ch_sc_mf', name: '好运小符 (+7%MF/+11%电抗)', short: '7MF/电', w: 1, h: 1, color: 'bg-teal-950/80 border-teal-500/70 text-teal-200', stats: { mf: 7, lightRes: 11 }, desc: '1×1 小符：+7% MF，+11% 电抗' }
    ];
    Game.drawer.runes.rune_29_sur = Math.max(2, Game.drawer.runes.rune_29_sur || 2);
  },

  buildGridMap(includeCube = this.carriesCubeInBag) {
    const grid = Array.from({ length: 4 }, () => Array.from({ length: 10 }, () => null));
    if (includeCube) {
      for (let r = 0; r < 2; r++) for (let c = 8; c < 10; c++) grid[r][c] = { kind: 'cube' };
    }
    for (const p of this.placedCharms) {
      for (let dr = 0; dr < p.charm.h; dr++) {
        for (let dc = 0; dc < p.charm.w; dc++) {
          if (p.row + dr < 4 && p.col + dc < 10) {
            grid[p.row + dr][p.col + dc] = { kind: 'charm', charm: p.charm, isHead: dr === 0 && dc === 0 };
          }
        }
      }
    }
    return grid;
  },

  getCharmSummary() {
    const grid = this.buildGridMap();
    let occupied = 0;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) if (grid[r][c]) occupied++;
    const freeCells = 40 - occupied;
    // v71 独立扩容赫拉迪姆次元战利品行囊：基础保底 28 格 + 护身符空余折算 + 方块盒折叠 +6 格（默认带方块盒 0 护符时 = 48 格 [4保险匣+44脏包]，全满40格护符时仍保底 34 格！）
    const cubeBonus = this.carriesCubeInBag ? 6 : 0;
    const bagCap = Math.min(52, Math.max(28, 28 + Math.floor(freeCells * 0.40) + cubeBonus));
    const agg: any = {
      allSkills: 0, skills: 0, life: 0, mana: 0, allRes: 0,
      lightRes: 0, fireRes: 0, coldRes: 0, poisonRes: 0,
      fhr: 0, frw: 0, mf: 0, gf: 0, str: 0, dex: 0, def: 0, ed: 0, flatDmg: 0,
      hasSunder: false
    };
    const activeSl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
    for (const { charm } of this.placedCharms) {
      const s = charm.stats || {};
      agg.allSkills += s.allSkills || 0;
      if (s.torchMastery && activeSl) {
        if (s.torchMastery === activeSl.primaryMastery) agg.skills += (s.skills || 3);
        else if (s.torchMastery === activeSl.secondaryMastery) agg.skills += Math.max(1, (s.skills || 3) - 1);
      } else {
        agg.skills += s.skills || 0;
      }
      agg.life += s.life || 0;
      agg.mana += s.mana || 0;
      agg.allRes += s.allRes || 0;
      agg.lightRes += s.lightRes || 0;
      agg.fireRes += s.fireRes || 0;
      agg.coldRes += s.coldRes || 0;
      agg.poisonRes += s.poisonRes || 0;
      agg.fhr += s.fhr || 0;
      agg.frw += s.frw || 0;
      agg.mf += s.mf || 0;
      agg.gf += s.gf || 0;
      agg.str += s.str || 0;
      agg.dex += s.dex || 0;
      agg.def += s.def || 0;
      agg.ed += s.ed || 0;
      agg.flatDmg += s.flatDmg || 0;
      if (s.sunderLight) agg.hasSunder = true;
    }
    return { occupied, freeCells, bagCap, agg };
  },

  getEffectiveBagCapacity() {
    return this.getCharmSummary().bagCap;
  },

  applyCharmBonusesToHero(st) {
    const { agg } = this.getCharmSummary();
    st.all_skills += agg.allSkills;
    st.charm_skills = (st.charm_skills || 0) + agg.skills;
    st.max_life += agg.life;
    st.max_mana = (st.max_mana || 0) + (agg.mana || 0);
    const cAll = agg.allRes || 0;
    st.lightning_resist += cAll + (agg.lightRes || 0);
    st.fire_resist += cAll + (agg.fireRes || 0);
    st.cold_resist += cAll + (agg.coldRes || 0);
    st.poison_resist += cAll + (agg.poisonRes || 0);
    st.faster_hit_recovery += agg.fhr;
    st.faster_run_walk = (st.faster_run_walk || 0) + (agg.frw || 0);
    st.magic_find += agg.mf;
    st.gold_find_pct = (st.gold_find_pct || 0) + (agg.gf || 0);
    st.strength = (st.strength || 0) + (agg.str || 0);
    st.dexterity = (st.dexterity || 0) + (agg.dex || 0);
    st.flat_defense = (st.flat_defense || 0) + (agg.def || 0);
    st.enhanced_damage_pct = (st.enhanced_damage_pct || 0) + (agg.ed || 0);
    st.flat_grief_damage = (st.flat_grief_damage || 0) + (agg.flatDmg || 0);
  },

  unequipCharmToReserve(charmUid) {
    const idx = this.placedCharms.findIndex(p => p.charm.uid === charmUid);
    if (idx < 0) return;
    const [removed] = this.placedCharms.splice(idx, 1);
    this.reserveCharms.unshift(removed.charm);
    if (removed.charm.uniqueGroup === 'sunder' || (removed.charm.stats && removed.charm.stats.sunderLight)) {
      Game.sunderEnabled = this.hasPlacedSunderCharm();
      getUiHooks().syncSunderCheckboxUI(Game.sunderEnabled);
    }
    syncLiveVitalsToAggregatedCaps();
    if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
    showToast(`已从 10×4 背包卸下【${removed.charm.name}】，腾出 ${removed.charm.h} 格拾取空间！`, 'info');
    renderAll();
  },

  autoPlaceFromReserve(charmUid) {
    const rIdx = this.reserveCharms.findIndex(c => c.uid === charmUid);
    if (rIdx < 0) return;
    const charm = this.reserveCharms[rIdx];
    if (charm.uniqueGroup) {
      const existingIdx = this.placedCharms.findIndex(p => p.charm.uniqueGroup === charm.uniqueGroup);
      if (existingIdx >= 0) {
        const oldEntry = this.placedCharms[existingIdx];
        this.reserveCharms.splice(rIdx, 1);
        this.placedCharms[existingIdx] = { charm, col: oldEntry.col, row: oldEntry.row };
        this.reserveCharms.unshift(oldEntry.charm);
        if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
        SoundFx.uniqueDrop();
        showToast(`唯一暗金原位以旧换新：已用【${charm.name}】替换原【${oldEntry.charm.name}】！`, 'gold');
        renderAll();
        return;
      }
    }
    const grid = this.buildGridMap();
    for (let c = 0; c <= 10 - charm.w; c++) {
      for (let r = 0; r <= 4 - charm.h; r++) {
        let ok = true;
        for (let dr = 0; dr < charm.h; dr++) {
          if (grid[r + dr][c] !== null) { ok = false; break; }
        }
        if (ok) {
          this.reserveCharms.splice(rIdx, 1);
          this.placedCharms.push({ charm, col: c, row: r });
          if (charm.uniqueGroup === 'sunder' || (charm.stats && charm.stats.sunderLight)) {
            Game.sunderEnabled = true;
            getUiHooks().syncSunderCheckboxUI(true);
          }
          if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
          SoundFx.socketClink();
          showToast(`已将【${charm.name}】置入背包 (${c + 1}列,${r + 1}行)，属性实时生效！`, 'gold');
          renderAll();
          return;
        }
      }
    }
    showToast(`10×4 背包内没有连续 ${charm.h} 格竖向空位放下【${charm.name}】！请先点击网格卸下其他护身符。`, 'warn');
  },

  generateProceduralCharm(forcedHeight = null, ilvlOpt = null, gcCubeBonus = false) {
    const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
    const ilvl = Math.max(12, Number(ilvlOpt) || (sl ? (sl.level || 85) : 85));
    const sizeRoll = Math.random();
    const h = (forcedHeight === 1 || forcedHeight === 2 || forcedHeight === 3)
      ? forcedHeight
      : (sizeRoll < 0.45 ? 1 : (sizeRoll < 0.70 ? 2 : 3));
    const sizeCn = h === 1 ? '小护身符(1×1)' : (h === 2 ? '大型护身符(1×2)' : '超大型护身符(1×3)');
    const maturity = Math.min(1, Math.max(0.35, ilvl / 85));
    const scRange = (mn: number, mx: number) => {
      const capMx = Math.max(mn, Math.round(mn + (mx - mn) * maturity));
      return [randInt(mn, capMx), mx] as const;
    };

    const structRoll = Math.random();
    const hasPrefix = gcCubeBonus ? (structRoll < 0.80) : (structRoll < 0.74);
    const hasSuffix = !hasPrefix ? true : (gcCubeBonus ? (Math.random() < 0.68) : (Math.random() < 0.57));

    const prefixPool: Array<{ w: number; build: () => any }> = [
      { w: 12, build: () => { const [v, mx] = h === 1 ? scRange(5, 11) : (h === 2 ? scRange(8, 15) : scRange(15, 30)); return { pfx: '琥珀之', short: `${v}电抗`, label: `+${v}% 电抗`, stats: { lightRes: v }, ratio: v / mx, color: 'bg-amber-950/80 border-amber-500/60 text-amber-200' }; } },
      { w: 12, build: () => { const [v, mx] = h === 1 ? scRange(5, 11) : (h === 2 ? scRange(8, 15) : scRange(15, 30)); return { pfx: '红玉之', short: `${v}火抗`, label: `+${v}% 火抗`, stats: { fireRes: v }, ratio: v / mx, color: 'bg-rose-950/80 border-rose-500/60 text-rose-200' }; } },
      { w: 12, build: () => { const [v, mx] = h === 1 ? scRange(5, 11) : (h === 2 ? scRange(8, 15) : scRange(15, 30)); return { pfx: '苍蓝之', short: `${v}冰抗`, label: `+${v}% 冰抗`, stats: { coldRes: v }, ratio: v / mx, color: 'bg-cyan-950/80 border-cyan-500/60 text-cyan-200' }; } },
      { w: 11, build: () => { const [v, mx] = h === 1 ? scRange(5, 11) : (h === 2 ? scRange(8, 15) : scRange(15, 30)); return { pfx: '翡翠之', short: `${v}毒抗`, label: `+${v}% 毒抗`, stats: { poisonRes: v }, ratio: v / mx, color: 'bg-lime-950/80 border-lime-500/60 text-lime-200' }; } },
      { w: 6,  build: () => { const [v, mx] = h === 1 ? scRange(3, 5)  : (h === 2 ? scRange(5, 8)  : scRange(8, 15));  return { pfx: '闪烁棱镜之', short: `${v}全抗`, label: `+${v}% 全抗`, stats: { allRes: v }, ratio: v / mx, color: 'bg-emerald-950/85 border-emerald-400/75 text-emerald-100' }; } },
      { w: 13, build: () => { const [v, mx] = h === 1 ? scRange(8, 17) : (h === 2 ? scRange(16, 34): scRange(28, 59)); return { pfx: '巨蛇法力之', short: `${v}法力`, label: `+${v} 法力`, stats: { mana: v }, ratio: v / mx, color: 'bg-indigo-950/80 border-indigo-400/65 text-indigo-200' }; } },
      { w: 12, build: () => {
        const [edV, edMx] = h === 1 ? scRange(5, 10) : (h === 2 ? scRange(10, 20) : scRange(18, 32));
        const [flV, flMx] = h === 1 ? scRange(1, 3)  : (h === 2 ? scRange(3, 6)   : scRange(5, 10));
        return { pfx: '尖锐破甲之', short: `+${flV}伤/${edV}ED`, label: `+${flV} 平伤/+${edV}% 增强伤害`, stats: { flatDmg: flV, ed: edV }, ratio: ((edV / edMx) + (flV / flMx)) * 0.5, color: 'bg-red-950/80 border-red-500/65 text-red-200' };
      } },
      { w: 11, build: () => { const [v, mx] = h === 1 ? scRange(12, 30): (h === 2 ? scRange(30, 60): scRange(55, 100)); return { pfx: '坚固铁壁之', short: `+${v}防`, label: `+${v} 防御`, stats: { def: v }, ratio: v / mx, color: 'bg-stone-900/90 border-stone-500/70 text-stone-200' }; } },
      { w: 10, build: () => { const [v, mx] = h === 1 ? scRange(3, 9)  : (h === 2 ? scRange(7, 16) : scRange(12, 26)); return { pfx: '雷鸣电弧之', short: `+${v}电伤`, label: `+${v} 元素点伤`, stats: { flatDmg: v }, ratio: v / mx, color: 'bg-sky-950/80 border-sky-500/65 text-sky-200' }; } },
      { w: 9,  build: () => { const [v, mx] = h === 1 ? scRange(6, 14) : (h === 2 ? scRange(14, 24): scRange(22, 38)); return { pfx: '狂猛战意之', short: `+${v}%ED`, label: `+${v}% 增强伤害`, stats: { ed: v }, ratio: v / mx, color: 'bg-orange-950/80 border-orange-500/65 text-orange-200' }; } }
    ];
    if (h === 3 && ilvl >= 42) {
      prefixPool.push({
        w: gcCubeBonus ? 25 : 17,
        build: () => ({ pfx: '专精导师之', short: '+1技能', label: '+1 专精技能', stats: { skills: 1 }, ratio: 1.0, isSkiller: true, color: 'bg-amber-950/90 border-amber-400/85 text-amber-100' })
      });
    }

    const suffixPool: Array<{ w: number; build: () => any }> = [
      { w: 18, build: () => {
        const maxLifeHere = h === 1 ? (ilvl >= 65 ? 20 : 16) : (h === 2 ? (ilvl >= 65 ? 35 : 26) : (ilvl >= 88 ? 45 : (ilvl >= 65 ? 40 : 30)));
        const minLifeHere = h === 1 ? 6 : (h === 2 ? 12 : 15);
        const v = randInt(minLifeHere, maxLifeHere);
        const sfxName = (h === 3 && v >= 41) ? '巨神生命' : '生命';
        return { sfx: sfxName, short: `${v}命`, label: `+${v} 生命`, stats: { life: v }, ratio: v / (h === 1 ? 20 : (h === 2 ? 35 : 45)), color: 'bg-rose-950/80 border-rose-400/65 text-rose-100' };
      } },
      { w: 13, build: () => { const v = h === 1 ? 5 : (h === 2 ? 8 : 12); return { sfx: '平衡', short: `${v}FHR`, label: `+${v}% 打击恢复(FHR)`, stats: { fhr: v }, ratio: 1.0, color: 'bg-sky-950/80 border-sky-400/65 text-sky-100' }; } },
      { w: 13, build: () => { const v = h === 1 ? 3 : (h === 2 ? 5 : 7);  return { sfx: '惯性疾跑', short: `${v}高跑`, label: `+${v}% 高跑(FRW)`, stats: { frw: v }, ratio: 1.0, color: 'bg-teal-950/80 border-teal-400/65 text-teal-100' }; } },
      { w: 14, build: () => { const [v, mx] = h === 1 ? scRange(3, 7)  : (h === 2 ? scRange(4, 6)  : scRange(6, 12)); return { sfx: '好运', short: `${v}MF`, label: `+${v}% 寻魔(MF)`, stats: { mf: v }, ratio: v / mx, color: 'bg-yellow-950/80 border-yellow-400/65 text-yellow-200' }; } },
      { w: 14, build: () => { const [v, mx] = h === 1 ? [randInt(1, 2), 2] : (h === 2 ? [randInt(2, 5), 5] : [randInt(3, 6), 6]); return { sfx: '巨力', short: `+${v}力`, label: `+${v} 力量`, stats: { str: v }, ratio: v / mx, color: 'bg-orange-950/80 border-orange-400/60 text-orange-200' }; } },
      { w: 14, build: () => { const [v, mx] = h === 1 ? [randInt(1, 2), 2] : (h === 2 ? [randInt(2, 5), 5] : [randInt(3, 6), 6]); return { sfx: '灵巧', short: `+${v}敏`, label: `+${v} 敏捷`, stats: { dex: v }, ratio: v / mx, color: 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200' }; } },
      { w: 14, build: () => { const [v, mx] = h === 1 ? scRange(5, 10) : (h === 2 ? scRange(10, 22): scRange(18, 40)); return { sfx: '贪婪聚金', short: `${v}GF`, label: `+${v}% 金币掉落`, stats: { gf: v }, ratio: v / mx, color: 'bg-amber-950/75 border-amber-500/55 text-amber-200' }; } }
    ];

    const pickWeighted = (pool: Array<{ w: number; build: () => any }>) => {
      const tot = pool.reduce((s, x) => s + x.w, 0);
      let r = Math.random() * tot;
      for (const it of pool) {
        if (r < it.w) return it.build();
        r -= it.w;
      }
      return pool[0].build();
    };

    const pRes = hasPrefix ? pickWeighted(prefixPool) : null;
    const sRes = hasSuffix ? pickWeighted(suffixPool) : null;
    const mergedStats: Record<string, number> = {};
    const labels: string[] = [];
    const shorts: string[] = [];
    let ratioAcc = 0;
    let ratioCnt = 0;

    if (pRes) {
      for (const [k, v] of Object.entries(pRes.stats)) mergedStats[k] = (mergedStats[k] || 0) + Number(v);
      labels.push(pRes.label);
      shorts.push(pRes.short);
      ratioAcc += pRes.ratio;
      ratioCnt += 1;
    }
    if (sRes) {
      for (const [k, v] of Object.entries(sRes.stats)) mergedStats[k] = (mergedStats[k] || 0) + Number(v);
      labels.push(sRes.label);
      shorts.push(sRes.short);
      ratioAcc += sRes.ratio;
      ratioCnt += 1;
    }
    const rollQualityPct = ratioCnt > 0 ? Math.round((ratioAcc / ratioCnt) * 100) : 75;
    const isGodly = Boolean(
      (mergedStats.skills && (mergedStats.life || 0) >= 38) ||
      (h === 1 && (mergedStats.allRes || 0) >= 5 && (mergedStats.life || 0) >= 18) ||
      (pRes && sRes && rollQualityPct >= 95)
    );
    const titleCore = `${pRes ? pRes.pfx : ''}${sizeCn}${sRes ? '·' + sRes.sfx : ''}`;
    const chosenColor = isGodly
      ? 'bg-amber-900/95 border-yellow-300 text-yellow-100'
      : (pRes?.isSkiller ? pRes.color : (pRes ? pRes.color : (sRes ? sRes.color : 'bg-stone-900/85 border-stone-500/70 text-stone-200')));

    return {
      uid: uid('chm'),
      ilvl,
      name: `${titleCore} (${labels.join(' / ')}${isGodly ? ' ★极品' : ''})`,
      short: `${isGodly ? '★' : ''}${shorts.join('+')}`,
      w: 1,
      h,
      rollQualityPct,
      isPerfect: isGodly,
      locked: Boolean(isGodly || mergedStats.skills),
      color: chosenColor,
      stats: mergedStats,
      desc: `${sizeCn} [iLvl ${ilvl} · 变量${rollQualityPct}%]：${labels.join(' · ')}`
    };
  },

  rollNewCharmWithDust() {
    if ((Game.drawer.materials.arcane_dust || 0) < 6) {
      showToast('奥术粉尘不足 6 点，无法灌注鉴定新护身符', 'error');
      return;
    }
    Game.drawer.materials.arcane_dust -= 6;
    const created = this.generateProceduralCharm(null, null, false);
    this.reserveCharms.unshift(created);
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    if (created.isPerfect || (created.stats && created.stats.skills)) SoundFx.uniqueDrop();
    else SoundFx.runeDrop();
    pushLog(`✦ 护符灌注出炉：【${created.name}】${created.locked ? ' [已自动加锁保护]' : ''}！`, created.isPerfect ? 'q-unique font-bold' : 'text-sky-200');
    showToast(`灌注出【${created.name}】已放入备用匣，点击即可装入 10×4 矩阵！`, 'gold');
    renderInventoryView();
  },

  getCharmSalvageReward(ch: any): { dust: number; shard: number; ember: number; label: string } {
    if (!ch || !ch.uniqueGroup) return { dust: 3, shard: 0, ember: 0, label: '奥术粉尘 +3' };
    if (ch.uniqueGroup === 'torch' || ch.uniqueGroup === 'anni' || ch.uniqueGroup === 'reaper') {
      return { dust: 18, shard: 0, ember: 1, label: '奥术粉尘 +18 · 永恒余烬 +1' };
    }
    return { dust: 12, shard: 3, ember: 0, label: '奥术粉尘 +12 · 铁匠碎块 +3' };
  },

  salvageReserveCharm(charmUid) {
    const idx = this.reserveCharms.findIndex(c => c.uid === charmUid);
    if (idx < 0) return false;
    const ch = this.reserveCharms[idx];
    if (ch.locked) {
      showToast(`【${ch.name}】已开启 🔒锁定防误拆保护！如需拆解请先点击 🔒 解锁`, 'warn');
      return false;
    }
    const rw = this.getCharmSalvageReward(ch);
    this.reserveCharms.splice(idx, 1);
    Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + rw.dust;
    if (rw.shard > 0) Game.drawer.materials.blacksmith_shard = (Game.drawer.materials.blacksmith_shard || 0) + rw.shard;
    if (rw.ember > 0) Game.drawer.materials.eternal_ember = (Game.drawer.materials.eternal_ember || 0) + rw.ember;
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    SoundFx.socketClink();
    pushLog(`已拆解备用护身符【${ch.name}】→ 回收 ${rw.label}`, ch.uniqueGroup ? 'text-amber-300 font-semibold' : 'text-sky-300');
    showToast(`已拆解【${ch.name}】→ ${rw.label}！`, ch.uniqueGroup ? 'gold' : 'info');
    renderAll();
    return true;
  },

  dedupeInferiorUniqueCharmsInReserve() {
    if (!Array.isArray(this.reserveCharms) || this.reserveCharms.length === 0) {
      showToast('备用护身符匣为空', 'info');
      return 0;
    }
    const scoreUniqueCharm = (ch: any): number => {
      const s = ch?.stats || {};
      return (s.allSkills || 0) * 500 + (s.skills || 0) * 300 + (s.allRes || 0) * 25 + (s.ed || 0) * 10 + (s.life || 0) * 6 + (s.mf || 0) * 8;
    };
    const groupKeyOf = (ch: any): string => {
      if (!ch || !ch.uniqueGroup) return '';
      if (ch.uniqueGroup === 'sunder') return `sunder:${this.resolveSunderCharmType(ch) || 'elem'}`;
      if (ch.uniqueGroup === 'torch') return `torch:${ch.stats?.torchMastery || 'any'}`;
      return `ug:${ch.uniqueGroup}`;
    };
    const bestScoreByKey = new Map<string, { bestUid: string; bestScore: number; count: number }>();
    for (const p of (this.placedCharms || [])) {
      const gk = groupKeyOf(p?.charm);
      if (!gk) continue;
      const sc = scoreUniqueCharm(p.charm) + 1; // 同分优先保留已装备在 10×4 矩阵中的那块
      const cur = bestScoreByKey.get(gk);
      if (!cur || sc > cur.bestScore) bestScoreByKey.set(gk, { bestUid: p.charm.uid, bestScore: sc, count: (cur?.count || 0) + 1 });
      else cur.count += 1;
    }
    for (const ch of this.reserveCharms) {
      const gk = groupKeyOf(ch);
      if (!gk) continue;
      const sc = scoreUniqueCharm(ch);
      const cur = bestScoreByKey.get(gk);
      if (!cur || sc > cur.bestScore) bestScoreByKey.set(gk, { bestUid: ch.uid, bestScore: sc, count: (cur?.count || 0) + 1 });
      else cur.count += 1;
    }
    const kept: any[] = [];
    let salvaged = 0, dustGain = 0, shardGain = 0, emberGain = 0;
    for (const ch of this.reserveCharms) {
      const gk = groupKeyOf(ch);
      const info = gk ? bestScoreByKey.get(gk) : null;
      if (info && info.count >= 2 && info.bestUid !== ch.uid && !ch.locked) {
        const rw = this.getCharmSalvageReward(ch);
        salvaged += 1;
        dustGain += rw.dust;
        shardGain += rw.shard;
        emberGain += rw.ember;
      } else {
        if (info && info.bestUid === ch.uid && info.count >= 2) ch.locked = true;
        kept.push(ch);
      }
    }
    if (salvaged <= 0) {
      showToast('备用匣内暂无可去重的重复次级唯一圣物护身符（同职业最佳火炬/最高属性毁灭/已锁护符均自动保留）', 'info');
      return 0;
    }
    this.reserveCharms = kept;
    Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + dustGain;
    Game.drawer.materials.blacksmith_shard = (Game.drawer.materials.blacksmith_shard || 0) + shardGain;
    Game.drawer.materials.eternal_ember = (Game.drawer.materials.eternal_ember || 0) + emberGain;
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    SoundFx.socketClink();
    const rewParts = [`粉尘 +${dustGain}`, shardGain ? `碎块 +${shardGain}` : '', emberGain ? `永恒余烬 +${emberGain}` : ''].filter(Boolean).join(' · ');
    pushLog(`♻【圣物护符去重】清理了 ${salvaged} 枚重复次级唯一护身符（最佳同款已自动🔒保护）→ ${rewParts}`, 'text-amber-300 font-bold');
    showToast(`♻ 已去重 ${salvaged} 枚次级重复圣物护符 → ${rewParts}`, 'gold');
    renderAll();
    return salvaged;
  },

  canRerollGrandCharm(ch) {
    return !!ch && !ch.locked && !ch.uniqueGroup && ch.w === 1 && ch.h === 3;
  },
  rerollGrandCharmInReserve(charmUid) {
    const idx = this.reserveCharms.findIndex(c => c.uid === charmUid);
    if (idx < 0) return false;
    const ch = this.reserveCharms[idx];
    if (!this.canRerollGrandCharm(ch)) {
      showToast('仅未锁定的普通 1×3 超大型护身符支持重洗，请先检查锁定状态', 'warn');
      return false;
    }
    if ((Game.drawer.materials.arcane_dust || 0) < 4) {
      showToast('重洗 1×3 超大板需要 4 点奥术粉尘（等效 3 颗完美宝石）', 'error');
      return false;
    }
    Game.drawer.materials.arcane_dust -= 4;
    const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
    const effIlvl = Math.max(ch.ilvl || 0, sl ? (sl.level || 85) : 85);
    const rerolled = this.generateProceduralCharm(3, effIlvl, true);
    ch.ilvl = rerolled.ilvl;
    ch.stats = rerolled.stats;
    ch.short = rerolled.short;
    ch.name = rerolled.name;
    ch.color = rerolled.color;
    ch.rollQualityPct = rerolled.rollQualityPct;
    ch.isPerfect = rerolled.isPerfect;
    ch.locked = rerolled.locked;
    ch.desc = rerolled.desc;
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    if (ch.isPerfect || (ch.stats && ch.stats.skills)) SoundFx.uniqueDrop();
    else SoundFx.runeDrop();
    pushLog(`↻ 三完美宝石重洗 1×3 超大板出炉：【${ch.name}】！`, ch.isPerfect ? 'q-unique font-bold' : 'text-amber-200 font-bold');
    showToast(`超大板重洗完成：【${ch.name}】！`, 'gold');
    renderAll();
    return true;
  },

  salvageNormalReserveCharms() {
    if (!Array.isArray(this.reserveCharms) || this.reserveCharms.length === 0) {
      showToast('备用护身符匣为空', 'info');
      return 0;
    }
    const kept = [];
    let salvaged = 0;
    for (const ch of this.reserveCharms) {
      if (!ch) continue;
      if (ch.uniqueGroup || ch.locked || ch.isPerfect || (ch.stats && ch.stats.skills)) {
        kept.push(ch);
      } else {
        salvaged += 1;
      }
    }
    if (salvaged <= 0) {
      showToast('备用匣内均为唯一圣物、技能板或已加锁极品护符，无可拆解普通护符', 'info');
      return 0;
    }
    this.reserveCharms = kept;
    const dustGain = salvaged * 3;
    Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + dustGain;
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    SoundFx.socketClink();
    pushLog(`🧹 批量拆解备用普通护身符 ×${salvaged} → 回收奥术粉尘 +${dustGain}（技能大板/极品/圣物均已安全保留）`, 'text-sky-300');
    showToast(`已拆解 ${salvaged} 枚普通备用护身符 → 奥术粉尘 +${dustGain}`, 'gold');
    renderAll();
    return salvaged;
  },

  getCubeSocketDist(maxSoc) {
    const m = Math.max(1, Math.min(6, maxSoc));
    const map: Record<number, number> = {};
    for (let d = 1; d <= 6; d++) {
      const s = Math.min(d, m);
      map[s] = (map[s] || 0) + 1;
    }
    return Object.entries(map).map(([soc, hits]) => ({ soc: Number(soc), pct: ((hits / 6) * 100).toFixed(1) }));
  },

  executeCubeSocketRoll() {
    const found = Game.wsSelectedHostUid ? findItemAnywhere(Game.wsSelectedHostUid) : null;
    if (!found) return;
    const host = found.item;
    if (host.corrupted) { showToast('已腐化装备结构已封锁，无法打孔', 'error'); return; }
    if (!BASES[host.baseId] || (BASES[host.baseId].maxSoc || 0) <= 0) {
      showToast('该装备部位（项链/戒指/腰带/手套/战靴）天生无插槽结构 (maxSoc=0)，无法打孔', 'error');
      return;
    }
    if (host.sockets > 0) { showToast('已有插槽无法重复打孔', 'error'); return; }
    if (host.quality === 'superior') {
      showToast('原版铁律触发：超强 (Superior) 底材无法使用赫拉迪姆方块公式打孔！请点击右侧【拉苏克任务打孔】必出满孔。', 'error');
      return;
    }
    if (host.quality !== 'normal') {
      showToast('方块打孔配方仅限普通无孔白板或无形灰板！暗金/亮金请用拉苏克打 1 孔。', 'error');
      return;
    }
    if ((Game.drawer.runes.rune_07_tal || 0) < 1 || (Game.drawer.runes.rune_10_thul || 0) < 1 || Game.drawer.materials.arcane_dust < 8) {
      showToast('材料不足：需要 7# Tal ×1、10# Thul ×1 与奥术粉尘 ×8', 'error');
      return;
    }
    Game.drawer.runes.rune_07_tal -= 1;
    Game.drawer.runes.rune_10_thul -= 1;
    Game.drawer.materials.arcane_dust -= 8;
    const maxSoc = BASES[host.baseId].maxSoc;
    const d6 = randInt(1, 6);
    const finalSoc = Math.min(d6, maxSoc);
    host.sockets = finalSoc;
    host.displayName = `${host.ethereal ? '无形的 ' : ''}${BASES[host.baseId].name} [${finalSoc}孔]`;
    SoundFx.socketClink();
    pushLog(`赫拉迪姆方块打孔：1d6 投出 ${d6} → 【${host.displayName}】成功打出 ${finalSoc} 孔！`, 'text-sky-300 font-bold');
    showToast(`方块 1d6 投出 ${d6} 点 → 成功开启 ${finalSoc} 孔！（可切至【符文镶嵌】制作无限/谜团）`, 'gold');
    if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
    renderAll();
  },

  executeLarzukQuestSocket() {
    const found = Game.wsSelectedHostUid ? findItemAnywhere(Game.wsSelectedHostUid) : null;
    if (!found) return;
    const host = found.item;
    if (host.corrupted) { showToast('已腐化装备结构已封锁，拉苏克亦无法打孔', 'error'); return; }
    if (!BASES[host.baseId] || (BASES[host.baseId].maxSoc || 0) <= 0) {
      showToast('该装备部位（项链/戒指/腰带/手套/战靴）天生无插槽结构 (maxSoc=0)，无法打孔', 'error');
      return;
    }
    if (host.sockets > 0) { showToast('该装备已有插槽', 'error'); return; }
    const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
    const qr = sl ? ensureSlotQuestRewards(sl) : null;
    let usedVoucher = false;
    if (qr && (qr.larzukVouchers || 0) > 0) {
      qr.larzukVouchers -= 1;
      usedVoucher = true;
    } else {
      if ((Game.drawer.materials.eternal_ember || 0) < 1) {
        showToast('缺少拉苏克任务打孔券或【永恒余烬 ×1】（首通各难度 D15 赠免费打孔券，讨伐守关魔神必掉永恒余烬）', 'error');
        return;
      }
      Game.drawer.materials.eternal_ember -= 1;
    }
    const maxSoc = BASES[host.baseId].maxSoc;
    const added = (host.quality === 'normal' || host.quality === 'superior') ? maxSoc : (host.quality === 'magic' ? randInt(1, 2) : 1);
    host.sockets = added;
    SoundFx.uniqueDrop();
    pushLog(`拉苏克打孔任务完成${usedVoucher ? '（消耗章节首通免费打孔券）' : ''}：【${host.displayName}】精准开启 ${added} 孔！`, 'text-amber-300 font-bold');
    showToast(`拉苏克为你打出了 ${added} 孔！${usedVoucher ? `(免材料消耗任务券，余 ${qr.larzukVouchers} 张)` : ''}`, 'gold');
    if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
    renderAll();
  },

  executeCraftCasterAmulet() {
    if ((Game.drawer.runes.rune_08_ral || 0) < 1 || (Game.drawer.materials.arcane_dust || 0) < 12) {
      showToast('材料不足：需要 8# 拉尔 (Ral) ×1 与奥术粉尘 ×12', 'error');
      return;
    }
    Game.drawer.runes.rune_08_ral -= 1;
    Game.drawer.materials.arcane_dust -= 12;

    const slNow = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot() : { level: 93 };
    const clvlNow = slNow?.level || 89;
    const gambledAmuIlvl = (typeof GheedGambleRuntime !== 'undefined' && GheedGambleRuntime.lastBlueAmuletIlvl)
      ? GheedGambleRuntime.lastBlueAmuletIlvl
      : null;
    const blueNow = gambledAmuIlvl || Math.max(1, Math.min(99, clvlNow >= 93 ? 94 : clvlNow));
    if (typeof GheedGambleRuntime !== 'undefined' && GheedGambleRuntime.lastBlueAmuletIlvl) {
      GheedGambleRuntime.lastBlueAmuletIlvl = null;
    }
    const cIlvlNow = Math.floor(clvlNow / 2) + Math.floor(blueNow / 2);
    const baseFcr = randInt(5, 10);
    const extraFcr = Math.random() < 0.45 ? 10 : 0;
    const totalFcr = baseFcr + extraFcr;
    const sk = (cIlvlNow >= 90 && Math.random() < 0.38) ? 2 : (Math.random() < 0.65 ? 1 : 0);
    const allRes = Math.random() < 0.7 ? randInt(12, 20) : 0;
    const life = randInt(28, 58);
    const mana = randInt(15, 45);
    const mods = [
      { stat: 'faster_cast_rate', value: totalFcr, source: 'crafted_fixed' },
      { stat: 'max_mana', value: mana, source: 'crafted_fixed' },
      { stat: 'mana_regen_pct', value: randInt(5, 10), source: 'crafted_fixed' },
      { stat: 'max_life', value: life, source: 'affix' }
    ];
    if (sk > 0) mods.unshift({ stat: 'all_skills', value: sk, source: 'affix' });
    if (allRes > 0) mods.push({ stat: 'all_resistances', value: allRes, source: 'affix' });

    const names = ['风暴项圈', '浩劫圣徽', '冥河之眼', '星辰锁链', '赫拉迪姆秘符'];
    const is220 = (sk === 2 && totalFcr === 20);
    const realAmuAffixes = [
      sk >= 2 ? 'pfx_archangel' : (sk === 1 ? 'pfx_initiate' : 'pfx_cobalt'),
      allRes > 0 ? 'pfx_prismatic' : 'pfx_duality_t2',
      extraFcr > 0 ? 'sfx_apprentice_t3' : 'sfx_precision_t3',
      'sfx_vita_t3'
    ];
    const amu = finalizeItemDefenseAndDamage({
      uid: uid('crf'),
      baseId: 'amulet_base',
      displayName: `${names[randInt(0, names.length - 1)]}${is220 ? ' [★2/20神链]' : ` (+${totalFcr}%FCR)`}`,
      quality: 'crafted',
      ilvl: cIlvlNow,
      alvl: cIlvlNow,
      identified: true,
      ethereal: false,
      sockets: 0,
      socketedRunes: [],
      socketedJewels: [],
      affixIds: realAmuAffixes,
      forgingPotential: randInt(26, 38),
      corrupted: false,
      modifiers: mods
    });
    Game.stash.unshift(amu);
    this.lastCraftedAmulet = amu;
    this.lastCraftedBlood = null;
    this.lastCraftedItem = amu;
    Game.selectedItemUid = amu.uid;
    if (is220) SoundFx.uniqueDrop(); else SoundFx.cubeTransmute();
    pushLog(`赫拉迪姆手工熔铸出炉：【${amu.displayName}】(${sk ? `+${sk}技能 · ` : ''}+${totalFcr}% FCR${allRes ? ` · +${allRes}%全抗` : ''}) 已存入公共大箱子！`, 'q-crafted font-bold');
    showToast(is220 ? '奇迹降临！熔铸出 +2技能/+20%FCR 满变毕业神链！' : `手工熔铸完成：【${amu.displayName}】已入公共箱`, 'gold');
    if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
    renderAll();
  },

  executeExtendedCraftRecipe(kind) {
    const slNow = typeof ChronicleRuntime !== 'undefined' ? ChronicleRuntime.getActiveSlot() : { level: 85 };
    const clvl = slNow?.level || 85;
    const cIlvl = Math.max(12, Math.min(99, clvl));
    const tierIdx = clvl < 38 ? 0 : (clvl < 73 ? 1 : 2);

    const RECIPES = {
      caster_helm: {
        rune: 'rune_10_thul', runeLbl: '10# 书尔 (Thul)', dust: 10,
        bases: ['circlet_base', 'tiara_base', 'diadem'],
        names: ['星辰圣冠', '秘法灵冕', '苍穹额环', '司辰天冠'],
        buildMods() {
          const fcr = randInt(10, 20);
          const sk = (cIlvl >= 78 && Math.random() < 0.45) ? 2 : 1;
          const mods = [
            { stat: 'all_skills', value: sk, source: 'affix' },
            { stat: 'faster_cast_rate', value: fcr, source: 'crafted_fixed' },
            { stat: 'max_mana', value: randInt(40, 85), source: 'crafted_fixed' },
            { stat: 'mana_regen_pct', value: randInt(10, 18), source: 'crafted_fixed' },
            { stat: 'all_resistances', value: randInt(12, 22), source: 'affix' }
          ];
          if (Math.random() < 0.55) mods.push({ stat: 'max_life', value: randInt(30, 62), source: 'affix' });
          else mods.push({ stat: 'magic_find', value: randInt(18, 32), source: 'affix' });
          return { mods, tag: `[施法橙冠 +${sk}技/+${fcr}%FCR]` };
        }
      },
      caster_armor: {
        rune: 'rune_07_tal', runeLbl: '7# 塔尔 (Tal)', dust: 12,
        bases: ['breast_plate', 'mage_plate', 'archon_plate'],
        names: ['以太秘铠', '星轨圣袍', '虚空铭甲', '赫拉迪姆法衣'],
        buildMods() {
          const fcr = randInt(10, 15);
          const mods = [
            { stat: 'all_skills', value: 1, source: 'affix' },
            { stat: 'faster_cast_rate', value: fcr, source: 'crafted_fixed' },
            { stat: 'faster_hit_recovery', value: randInt(15, 24), source: 'crafted_fixed' },
            { stat: 'max_mana', value: randInt(38, 75), source: 'crafted_fixed' },
            { stat: 'all_resistances', value: randInt(14, 24), source: 'affix' },
            { stat: 'enhanced_defense_pct', value: randInt(80, 145), source: 'affix' }
          ];
          if (Math.random() < 0.5) mods.push({ stat: 'damage_reduced_pct', value: randInt(6, 10), source: 'affix' });
          return { mods, tag: `[施法橙甲 +1技/+${fcr}%FCR]` };
        }
      },
      caster_weapon: {
        rune: 'rune_03_tir', runeLbl: '3# 特尔 (Tir)', dust: 12,
        bases: ['jared_stone', 'oculus_base', 'dimensional_shard'],
        names: ['裂界魔枢', '风暴星核', '以太权杖', '深渊法珠'],
        buildMods() {
          const fcr = randInt(15, 25);
          const pierce = randInt(8, 15);
          const sk = cIlvl >= 65 ? 2 : 1;
          const mods = [
            { stat: 'all_skills', value: sk, source: 'affix' },
            { stat: 'faster_cast_rate', value: fcr, source: 'crafted_fixed' },
            { stat: 'arcane_overclock_pct', value: randInt(18, 32), source: 'crafted_fixed' },
            { stat: 'enemy_light_res_pierce', value: pierce, source: 'crafted_fixed' },
            { stat: 'max_mana', value: randInt(40, 80), source: 'affix' }
          ];
          return { mods, tag: `[施法橙球 +${sk}技/-${pierce}%穿透]` };
        }
      },
      blood_weapon: {
        rune: 'rune_11_amn', runeLbl: '11# 安姆 (Amn)', dust: 12,
        bases: ['crystal_sword', 'dimensional_blade', 'phase_blade'],
        names: ['嗜血断魂刃', '猩红裁决剑', '亚瑞特血锋', '狂战屠魔剑'],
        buildMods() {
          const ed = randInt(215, 290);
          const ll = randInt(5, 9);
          const ias = randInt(20, 35);
          const mods = [
            { stat: 'enhanced_damage_pct', value: ed, source: 'crafted_fixed' },
            { stat: 'life_leech_pct', value: ll, source: 'crafted_fixed' },
            { stat: 'max_life', value: randInt(45, 85), source: 'crafted_fixed' },
            { stat: 'increased_attack_speed', value: ias, source: 'affix' },
            { stat: 'crushing_blow_pct', value: randInt(12, 20), source: 'affix' },
            { stat: 'crit_deadly_pct', value: randInt(15, 24), source: 'affix' }
          ];
          return { mods, tag: `[鲜血橙刃 +${ed}%ED/+${ias}%IAS]` };
        }
      },
      blood_boots: {
        rune: 'rune_05_eth', runeLbl: '5# 爱斯 (Eth)', dust: 10,
        bases: ['heavy_boots', 'battle_boots', 'myrmidon_greaves'],
        names: ['踏血疾风靴', '猩红战神胫', '猎魔追猎靴', '不灭血行靴'],
        buildMods() {
          const frw = randInt(25, 35);
          const ll = randInt(3, 6);
          const mods = [
            { stat: 'faster_run_walk', value: frw, source: 'crafted_fixed' },
            { stat: 'life_leech_pct', value: ll, source: 'crafted_fixed' },
            { stat: 'max_life', value: randInt(40, 75), source: 'crafted_fixed' },
            { stat: 'all_resistances', value: randInt(12, 20), source: 'affix' }
          ];
          if (Math.random() < 0.55) mods.push({ stat: 'crushing_blow_pct', value: randInt(10, 15), source: 'affix' });
          else mods.push({ stat: 'magic_find', value: randInt(20, 34), source: 'affix' });
          return { mods, tag: `[鲜血橙靴 +${frw}%高跑/+${ll}%吸血]` };
        }
      },
      safety_shield: {
        rune: 'rune_06_ith', runeLbl: '6# 伊司 (Ith)', dust: 10,
        bases: ['kite_shield', 'round_shield', 'monarch'],
        names: ['圣护偏折壁垒', '不朽铁幕盾', '撒卡兰姆棱镜', '庇护所坚盾'],
        buildMods() {
          const blk = randInt(15, 22);
          const dr = randInt(8, 12);
          const res = randInt(18, 28);
          const mods = [
            { stat: 'shield_block_bonus_pct', value: blk, source: 'crafted_fixed' },
            { stat: 'damage_reduced_pct', value: dr, source: 'crafted_fixed' },
            { stat: 'all_resistances', value: res, source: 'crafted_fixed' },
            { stat: 'faster_hit_recovery', value: 17, source: 'affix' },
            { stat: 'enhanced_defense_pct', value: randInt(90, 160), source: 'affix' }
          ];
          if (Math.random() < 0.5) mods.unshift({ stat: 'all_skills', value: 1, source: 'affix' });
          if (Math.random() < 0.45) mods.push({ stat: 'cannot_be_frozen', value: 1, source: 'affix' });
          return { mods, tag: `[圣护橙盾 +${blk}%格挡/+${dr}%物免]` };
        }
      }
    };

    const spec = RECIPES[kind];
    if (!spec) return null;
    if ((Game.drawer.runes[spec.rune] || 0) < 1 || (Game.drawer.materials.arcane_dust || 0) < spec.dust) {
      showToast(`材料不足：该手工配方需要 ${spec.runeLbl} ×1 与奥术粉尘 ×${spec.dust}`, 'error');
      return null;
    }
    Game.drawer.runes[spec.rune] -= 1;
    Game.drawer.materials.arcane_dust -= spec.dust;

    const baseId = spec.bases[tierIdx];
    const built = spec.buildMods();
    const crafted = finalizeItemDefenseAndDamage({
      uid: uid('crf_ex'),
      baseId,
      displayName: `${spec.names[randInt(0, spec.names.length - 1)]} ${built.tag}`,
      quality: 'crafted',
      ilvl: cIlvl,
      alvl: cIlvl,
      identified: true,
      ethereal: false,
      sockets: 0,
      socketedRunes: [],
      socketedJewels: [],
      affixIds: ['pfx_prismatic', 'pfx_duality_t2', 'sfx_apprentice_t3', 'sfx_vita_t3'],
      forgingPotential: randInt(26, 38),
      corrupted: false,
      modifiers: built.mods
    });
    this.lastCraftedItem = crafted;
    Game.stash.unshift(crafted);
    Game.selectedItemUid = crafted.uid;
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    SoundFx.cubeTransmute();
    pushLog(`赫拉迪姆手工橙装出炉：【${crafted.displayName}】(底材: ${BASES[baseId]?.name.split(' ')[0] || baseId}) 已存入公共大箱子！`, 'q-crafted font-bold');
    showToast(`手工熔铸完成：【${crafted.displayName}】已存入大箱子！`, 'gold');
    renderAll();
    return crafted;
  },

  executeCraftBloodRing() {
    if ((Game.drawer.runes.rune_12_sol || 0) < 1 || (Game.drawer.materials.arcane_dust || 0) < 10) {
      showToast('材料不足：鲜血戒指需要 12# 索尔 (Sol) ×1 与奥术粉尘 ×10', 'error');
      return null;
    }
    Game.drawer.runes.rune_12_sol -= 1;
    Game.drawer.materials.arcane_dust -= 10;
    const ll = randInt(3, 8);
    const life = randInt(25, 58);
    const str = randInt(10, 24);
    const mods = [
      { stat: 'life_leech_pct', value: ll, source: 'crafted_fixed' },
      { stat: 'max_life', value: life, source: 'crafted_fixed' },
      { stat: 'strength', value: str, source: 'crafted_fixed' }
    ];
    if (Math.random() < 0.55) mods.push({ stat: 'faster_cast_rate', value: 10, source: 'affix' });
    else mods.push({ stat: 'increased_attack_speed', value: 15, source: 'affix' });
    if (Math.random() < 0.75) mods.push({ stat: 'all_resistances', value: randInt(10, 16), source: 'affix' });
    if (Math.random() < 0.65) mods.push({ stat: 'crit_deadly_pct', value: randInt(12, 20), source: 'affix' });
    else mods.push({ stat: 'keystone_synergy_pct', value: randInt(16, 28), source: 'affix' });

    const names = ['鲜血之握', '腥红指环', '嗜血盘蛇', '不朽血契', '冥河血印'];
    const ring = finalizeItemDefenseAndDamage({
      uid: uid('crf_br'),
      baseId: 'obsidian_signet',
      displayName: `${names[randInt(0, names.length - 1)]} [鲜血橙戒 +${ll}%LL]`,
      quality: 'crafted',
      ilvl: 90,
      alvl: 90,
      identified: true,
      ethereal: false,
      sockets: 0,
      socketedRunes: [],
      socketedJewels: [],
      affixIds: ['pfx_prismatic', 'pfx_duality_t2', 'sfx_apprentice_t3', 'sfx_precision_t3'],
      forgingPotential: randInt(26, 38),
      corrupted: false,
      modifiers: mods
    });
    this.lastCraftedBlood = ring;
    this.lastCraftedItem = ring;
    Game.stash.unshift(ring);
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    SoundFx.uniqueDrop();
    pushLog(`鲜血系手工橙戒出炉：【${ring.displayName}】(+${ll}%吸血 / +${life}生命 / +${str}力量) 已存入公共大箱子！`, 'q-crafted font-bold');
    showToast(`熔铸出【${ring.displayName}】已存入大箱子！`, 'gold');
    renderAll();
    return ring;
  },

  executeCraftBloodBelt() {
    if ((Game.drawer.runes.rune_07_tal || 0) < 1 || (Game.drawer.materials.arcane_dust || 0) < 10) {
      showToast('材料不足：鲜血重扣带需要 7# 塔尔 (Tal) ×1 与奥术粉尘 ×10', 'error');
      return null;
    }
    Game.drawer.runes.rune_07_tal -= 1;
    Game.drawer.materials.arcane_dust -= 10;
    const ow = randInt(15, 35);
    const ll = randInt(3, 6);
    const life = randInt(38, 78);
    const mods = [
      { stat: 'open_wounds_chance_pct', value: ow, source: 'crafted_fixed' },
      { stat: 'life_leech_pct', value: ll, source: 'crafted_fixed' },
      { stat: 'max_life', value: life, source: 'crafted_fixed' },
      { stat: 'faster_hit_recovery', value: 24, source: 'affix' }
    ];
    if (Math.random() < 0.6) mods.push({ stat: 'damage_reduced_pct', value: randInt(7, 11), source: 'affix' });
    if (Math.random() < 0.65) mods.push({ stat: 'faster_run_walk', value: randInt(20, 30), source: 'affix' });
    else mods.push({ stat: 'all_resistances', value: randInt(12, 18), source: 'affix' });

    const names = ['断魂血带', '腥红重扣', '狂战血索', '红门猎杀带'];
    const belt = finalizeItemDefenseAndDamage({
      uid: uid('crf_bb'),
      baseId: 'runic_belt',
      displayName: `${names[randInt(0, names.length - 1)]} [鲜血橙腰 +${ow}%撕裂]`,
      quality: 'crafted',
      ilvl: 90,
      alvl: 90,
      identified: true,
      ethereal: false,
      sockets: 0,
      socketedRunes: [],
      socketedJewels: [],
      affixIds: ['pfx_prismatic', 'sfx_balance', 'sfx_zephyr_frw', 'sfx_ironward_t2'],
      forgingPotential: randInt(26, 38),
      corrupted: false,
      modifiers: mods
    });
    this.lastCraftedBlood = belt;
    this.lastCraftedItem = belt;
    Game.stash.unshift(belt);
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    SoundFx.uniqueDrop();
    pushLog(`鲜血系手工重腰带出炉：【${belt.displayName}】(+${ow}%撕裂断自愈 / +24%FHR) 已存入公共大箱子！`, 'q-crafted font-bold');
    showToast(`熔铸出【${belt.displayName}】已存入大箱子！`, 'gold');
    renderAll();
    return belt;
  },

  executeCraftBloodGloves() {
    if ((Game.drawer.runes.rune_09_ort || 0) < 1 || (Game.drawer.materials.arcane_dust || 0) < 10) {
      showToast('材料不足：鲜血压碎手套需要 9# 欧特 (Ort) ×1 与奥术粉尘 ×10', 'error');
      return null;
    }
    Game.drawer.runes.rune_09_ort -= 1;
    Game.drawer.materials.arcane_dust -= 10;
    const cb = randInt(6, 10);
    const ll = randInt(2, 4);
    const life = randInt(16, 30);
    const rolled = rollRealAffixesForCrafted('gloves', 90, 1, 2);
    const hasIasRoll = rolled.mods.some(m => m.stat === 'increased_attack_speed');
    if (!hasIasRoll && Math.random() < 0.55) {
      rolled.mods.unshift({ stat: 'increased_attack_speed', value: 20, source: 'affix' });
      if (!rolled.affixIds.includes('sfx_readiness_t3')) rolled.affixIds.push('sfx_readiness_t3');
    }
    const totalIas = rolled.mods.filter(m => m.stat === 'increased_attack_speed').reduce((acc, m) => acc + m.value, 0);
    const is2010 = totalIas >= 20 && cb >= 10;
    const mods = [
      { stat: 'crushing_blow_pct', value: cb, source: 'crafted_fixed' },
      { stat: 'life_leech_pct', value: ll, source: 'crafted_fixed' },
      { stat: 'max_life', value: life, source: 'crafted_fixed' },
      ...rolled.mods
    ];
    const names = ['碎骨血爪', '狂屠铁握', '腥红拳套', '弑神护手'];
    const gloves = finalizeItemDefenseAndDamage({
      uid: uid('crf_bg'),
      baseId: 'vampirebone_gloves',
      displayName: `${names[randInt(0, names.length - 1)]} [${is2010 ? '★20IAS/10CB神手' : `鲜血CB手 +${cb}%CB`}]`,
      quality: 'crafted',
      ilvl: 90,
      alvl: 90,
      identified: true,
      ethereal: false,
      sockets: 0,
      socketedRunes: [],
      socketedJewels: [],
      affixIds: rolled.affixIds,
      forgingPotential: randInt(26, 38),
      corrupted: false,
      modifiers: mods
    });
    this.lastCraftedBlood = gloves;
    this.lastCraftedItem = gloves;
    Game.stash.unshift(gloves);
    Game.selectedItemUid = gloves.uid;
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    SoundFx.uniqueDrop();
    pushLog(`鲜血系压碎手套出炉：【${gloves.displayName}】(+${cb}%压碎CB / +${ll}%吸血${totalIas ? ` / +${totalIas}%IAS` : ''}) 已存入公共大箱子！`, 'q-crafted font-bold');
    showToast(`熔铸出【${gloves.displayName}】已存入大箱子！`, 'gold');
    renderAll();
    return gloves;
  },

  executeConvertDuplicateSetPiece(sourceUid) {
    if (!sourceUid) {
      showToast('请先选择一件未上锁的闲置绿色套装部件', 'warn');
      return null;
    }
    const found = findItemAnywhere(sourceUid);
    if (!found || found.loc === 'equipped' || found.item.quality !== 'set' || found.item.locked) {
      showToast('仅未穿戴且未上锁的绿色套装部件可投入同套转换', 'warn');
      return null;
    }
    if ((Game.drawer.materials.arcane_dust || 0) < 10 || (Game.drawer.materials.blacksmith_shard || 0) < 2) {
      showToast('材料不足：同套绿装定向转换需要 10 奥术粉尘 + 2 铁匠碎块', 'error');
      return null;
    }
    const srcDef = SET_ITEMS.find(x => x.id === found.item.setItemId);
    if (!srcDef) return null;
    const siblings = SET_ITEMS.filter(x => x.setId === srcDef.setId && x.id !== srcDef.id);
    if (siblings.length === 0) return null;

    Game.drawer.materials.arcane_dust -= 10;
    Game.drawer.materials.blacksmith_shard -= 2;

    // v69 按套装部件稀有度权重重铸同家族其他部件（T1 漆甲/神圣甲/权杖核心件权重 0.14，保留毕业部件追猎成就感！）
    const targetDef = rollWeightedSetFromPool(siblings) || siblings[randInt(0, siblings.length - 1)];

    const converted = createItemFromSet(targetDef.id, true);
    if (found.loc === 'bag') Game.bag.splice(found.idx, 1, converted);
    else Game.stash.splice(found.idx, 1, converted);

    if (Game.grail && Game.grail.sets) Game.grail.sets.add(targetDef.id);
    Game.selectedItemUid = converted.uid;
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    SoundFx.uniqueDrop();
    pushLog(`✦ 赫拉迪姆同套重铸：已将【${found.item.displayName}】定向转换为同家族【${converted.displayName}】！`, 'q-set font-bold');
    showToast(`同套绿装转换成功：获得【${converted.displayName}】！`, 'gold');
    renderAll();
    return converted;
  },

};

export const GheedGambleRuntime: any = {
  lastGambledItems: [],
  lastGambleSummary: null,
  lastBlueAmuletIlvl: null,
  autoSalvageTrash: false,
  STOCK: [
    { id: 'gmb_circlet', name: '神秘头环 (权冠/军帽/皇冠)', basePool: ['diadem', 'shako_base', 'corona'], baseCost: 5800, desc: '可搏【格里风之眼】【谐角之冠】【年纪之冠】【塔·拉夏头】或 +2技能/+20%FCR 传世亮金头环' },
    { id: 'gmb_amulet', name: '神秘护身符 (秘法项链)', basePool: ['amulet_base'], baseCost: 6200, desc: '可搏【马拉的万花筒】【大君之怒】【塔·拉夏项链】，且稳定产出 Lv.93 手工施法橙链所需高 ilvl 蓝链！' },
    { id: 'gmb_ring', name: '神秘指环 (秘银/黑曜双戒)', basePool: ['ring_base', 'obsidian_signet'], baseCost: 5500, desc: '可搏【乔丹之石 (SoJ)】【布尔凯索婚戒】【灰烬双生圣印】或双吸全抗亮金戒（支持左右双戒指同戴！）' },
    { id: 'gmb_quiver', name: '神秘猎鹰箭袋 (游侠副手)', basePool: ['bladed_quiver'], baseCost: 4900, desc: '朔风游侠专属副手：可搏【暮光猎神绿装箭袋】、暗金穿刺箭袋或高 IAS 双暴亮金箭袋' },
    { id: 'gmb_druid', name: '神秘古树圣物 (狼头/魂匣/图腾杖)', basePool: ['sky_spirit', 'worldtree_fetish', 'oaken_wand'], baseCost: 5100, desc: '荒野古祭司与召唤流专属：可搏【加尔的长发】【世界树暗金魂匣】【万兽古契绿装】或 +召唤兽群亮金圣物' },
    { id: 'gmb_weapon', name: '神秘远古主武 (弓/重弩/剑/法球/爪)', basePool: ['hydra_bow', 'grand_matron_bow', 'repeater_xbow', 'phase_blade', 'dimensional_shard', 'runic_talons', 'flail'], baseCost: 7200, desc: '重金豪赌毕业主武：可搏【风之力】【死亡深度】【末日机括重弩】【巴特克猛击】或高 ED 亮金兵刃' },
    { id: 'gmb_gloves_boots', name: '神秘手靴护具 (法拳/安置手/蚀肉/战旅)', basePool: ['light_gauntlets', 'vampirebone_gloves', 'battle_boots', 'myrmidon_greaves'], baseCost: 4800, desc: '新槽位定向盲赌：可搏【法师之拳】【安置手】【卓古拉之握】【蚀肉骑士】【战争旅者】【沙暴之旅】或 20IAS 双抗亮金手靴' },
    { id: 'gmb_armor_shield_belt', name: '神秘重甲圣盾扣带 (海蛇皮/暴风盾/技能腰)', basePool: ['serpentskin', 'archon_plate', 'monarch', 'zakarum_shield', 'spiderweb_sash', 'runic_belt'], baseCost: 5600, desc: '防具中坚盲赌：可搏【海蛇皮】【暴风之盾】【饰金盾】【蜘蛛之网】【雷神之力】【世界之石断片扣带】' }
  ],

  getSingleCost(stockItem, charLvl) {
    const raw = Math.round(stockItem.baseCost + charLvl * 390);
    const hasGheedDiscount = typeof Stage6Runtime !== 'undefined' && Stage6Runtime.hasPlacedGheedCharm();
    return hasGheedDiscount ? Math.round(raw * 0.85) : raw;
  },

  executeGamble(stockId, count = 1) {
    const stock = this.STOCK.find(s => s.id === stockId) || this.STOCK[0];
    const sl = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : { level: 85 };
    const clvl = sl ? (sl.level || 85) : 85;
    const unitCost = this.getSingleCost(stock, clvl);
    const totalCost = unitCost * count;
    const curGold = Game.drawer.materials.gold || 0;
    if (curGold < totalCost) {
      showToast(`金币不足！需要 ${totalCost.toLocaleString()} 金币（当前金库 ${curGold.toLocaleString()}），刷怪或分解过渡装可快速攒金`, 'warn');
      return;
    }
    Game.drawer.materials.gold = curGold - totalCost;
    const results = [];
    let hitHigh = false;
    let salvagedCount = 0;
    let refundGoldTotal = 0;
    let refundDustTotal = 0;
    let refundShardTotal = 0;
    let fullContainerDustCount = 0;

    for (let i = 0; i < count; i++) {
      // 原版暗黑2基德赌博等级公式：ilvl = clamp(clvl + rand(-5, +4), 5, 99)
      const gIlvl = Math.max(5, Math.min(99, clvl + randInt(-5, 4)));
      const rawBaseId = stock.basePool[randInt(0, stock.basePool.length - 1)];
      const baseId = BASES[rawBaseId] ? rawBaseId : 'diadem';
      const roll = Math.random();
      let item = null;

      const uniqCandidates = UNIQUES.filter(u => !u.isMonsterInfrequent && !u.isWt3PinnacleRelic && u.baseId === baseId && (u.qlvl || 1) <= gIlvl + 8);
      const setCandidates = SET_ITEMS.filter(si => si.baseId === baseId && (si.qlvl || 1) <= gIlvl + 8);

      // v69 还原古修会正统基德赌博圣杯稀有度（暗金 ~1/2200 = 0.045%，绿装 ~1/1050 = 0.095%，彻底堵死金币秒刷满圣杯后门！）
      const luckMult = (typeof getGrailBonuses === 'function') ? (getGrailBonuses().gheedLuckMult || 1.0) : 1.0;
      const uPickCand = (roll < 0.00045 * luckMult && uniqCandidates.length > 0) ? rollWeightedUniqueFromPool(uniqCandidates) : null;
      const sPickCand = (!uPickCand && roll < 0.00140 * luckMult && setCandidates.length > 0) ? rollWeightedSetFromPool(setCandidates) : null;
      if (uPickCand && Math.random() < getUniqueGrailRarityTier(uPickCand).gate) {
        const lp = gIlvl >= 65 && Math.random() < 0.30 ? randInt(1, 2) : 0;
        item = createItemFromUnique(uPickCand.id, true, lp);
        Game.grail.uniques.add(uPickCand.id);
        hitHigh = true;
      } else if (sPickCand && Math.random() < getSetGrailRarityTier(sPickCand).gate) {
        item = createItemFromSet(sPickCand.id, true);
        Game.grail.sets.add(sPickCand.id);
        hitHigh = true;
      } else if (roll < 0.38) {
        item = createRareItem(baseId, gIlvl, true, 4);
      } else {
        item = createRareItem(baseId, gIlvl, true, 2);
        item.quality = 'magic';
        item.displayName = `赌博之魔法${BASES[baseId].name} [ilvl ${gIlvl}]`;
        if (baseId === 'amulet_base') {
          this.lastBlueAmuletIlvl = gIlvl;
          Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + 4;
        }
      }
      item.ilvl = gIlvl;

      // 若开启「自动拆解非高价值过渡装」：保留暗金、绿装与带技能词缀的极品亮金，其余现场折算粉尘+回血25%金币，绝不塞爆大箱子！
      const isJackpotRare = item.quality === 'rare' && (item.modifiers || []).some(m => m.stat === 'all_skills' || m.stat === 'sorceress_skills' || (m.stat === 'faster_cast_rate' && m.value >= 18));
      const shouldKeep = !this.autoSalvageTrash || item.quality === 'unique' || item.quality === 'set' || isJackpotRare;
      if (!shouldKeep) {
        const refund = Math.round(unitCost * 0.25);
        const dustGain = item.quality === 'rare' ? 3 : 4;
        const shardGain = item.quality === 'rare' ? 2 : 0;
        Game.drawer.materials.gold += refund;
        Game.drawer.materials.arcane_dust = (Game.drawer.materials.arcane_dust || 0) + dustGain;
        Game.drawer.materials.blacksmith_shard = (Game.drawer.materials.blacksmith_shard || 0) + shardGain;
        salvagedCount += 1;
        refundGoldTotal += refund;
        refundDustTotal += dustGain;
        refundShardTotal += shardGain;
        continue;
      }

      // 优先存入同域公共大箱子（营地安全赌博），若深渊裂隙内则入随身包
      const canStash = typeof ChronicleRuntime === 'undefined' || ChronicleRuntime.canAccessSharedStashHere();
      if (canStash && Game.stash.length < 160) {
        Game.stash.unshift(item);
      } else {
        const cap = typeof Stage6Runtime !== 'undefined' ? Stage6Runtime.getEffectiveBagCapacity() : 48;
        if (Game.bag.length < cap) {
          Game.bag.push(item);
          if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.rebalanceDualSatchel(item);
        } else {
          Game.drawer.materials.arcane_dust += 5;
          fullContainerDustCount += 1;
          refundDustTotal += 5;
          continue;
        }
      }
      Game.selectedItemUid = item.uid;
      results.unshift(item);
    }

    this.lastGambledItems = results.slice(0, 6);
    this.lastGambleSummary = {
      kind: 'gamble',
      stockName: stock.name,
      requestedCount: count,
      spentGold: totalCost,
      keptCount: results.length,
      salvagedCount,
      fullContainerDustCount,
      refundGold: refundGoldTotal,
      refundDust: refundDustTotal,
      refundShards: refundShardTotal,
    };
    if (typeof ChronicleRuntime !== 'undefined') ChronicleRuntime.syncLedgerScopesAndSave();
    if (hitHigh) {
      const prizeItem = results.find(x => x.quality === 'unique' || x.quality === 'set');
      const t0Gambled = results.find(x => isT0DropItem(x, BASES[x.baseId]));
      if (t0Gambled) {
        if (typeof SoundFx.t0GrailDrop === 'function') SoundFx.t0GrailDrop();
        else SoundFx.uniqueDrop();
        getUiHooks().triggerT0DropCeremony({
          tier: t0Gambled.quality === 'set' ? 'set' : 'unique',
          title: t0Gambled.displayName,
          subTag: '基德神秘盲赌 · 太古圣杯奇迹出货',
          itemUid: t0Gambled.uid
        });
        if (typeof StageBridge !== 'undefined') {
          StageBridge.spawnLootBeam({ tier: t0Gambled.quality === 'set' ? 'set' : 'unique', isT0: true, label: t0Gambled.displayName, subTag: '★T0基德圣杯', itemUid: t0Gambled.uid });
        }
      } else {
        SoundFx.uniqueDrop();
      }
      pushLog(`🎲【基德赌博奇迹出货】花费 ${totalCost.toLocaleString()} 金币赌出了暗金/绿装圣物：【${prizeItem?.displayName}】！`, 'q-unique font-bold');
      showToast(`基德赌博欧皇爆发！赌出【${prizeItem?.displayName}】！`, 'gold');
    } else {
      SoundFx.socketClink();
      showToast(`基德揭晓 ${count} 件神秘装备（已自动鉴定入库）${this.lastBlueAmuletIlvl ? ` · 最新蓝链 ilvl ${this.lastBlueAmuletIlvl}` : ''}`, 'info');
    }
    renderAll();
  },

  buyDrognanTeleportStaff() {
    const price = 6500;
    const gold = Game.drawer.materials.gold || 0;
    if (gold < price) {
      showToast(`金币不足！直购聚气传送杖需要 ${price.toLocaleString()} 金币（当前 ${gold.toLocaleString()}）`, 'warn');
      return;
    }
    Game.drawer.materials.gold = gold - price;
    const staff = finalizeItemDefenseAndDamage({
      uid: uid('tstaff'),
      baseId: 'oaken_wand',
      displayName: '卓格南的传送聚气长杖 [双手飞图杖]',
      isTwoHandedItem: true,
      quality: 'magic',
      ilvl: 24,
      alvl: 24,
      reqLvlOverride: 18,
      identified: true,
      ethereal: false,
      sockets: 0,
      socketedRunes: [],
      affixIds: [],
      curTeleCharges: 33,
      modifiers: [
        { stat: 'faster_cast_rate', value: 20, source: 'affix' },
        { stat: 'max_mana', value: 45, source: 'affix' },
        { stat: 'teleport_charges', value: 33, source: 'affix' }
      ]
    });
    Game.stash.unshift(staff);
    this.lastGambledItems.unshift(staff);
    if (this.lastGambledItems.length > 6) this.lastGambledItems.length = 6;
    this.lastGambleSummary = {
      kind: 'direct_staff',
      stockName: '卓格南的传送聚气长杖',
      requestedCount: 1,
      spentGold: price,
      keptCount: 1,
      salvagedCount: 0,
      fullContainerDustCount: 0,
      refundGold: 0,
      refundDust: 0,
      refundShards: 0,
    };
    if (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) {
      ChronicleRuntime.syncLedgerScopesAndSave();
    }
    SoundFx.portalWhoosh();
    pushLog(`🔮 从黑市秘柜购入【${staff.displayName}】(33/33 聚气传送 + 20%FCR)！前往行囊将其挂载至副手 II 栏即可体验越层飞图与 TP 救随从！`, 'text-fuchsia-300 font-bold');
    showToast('已购入【卓格南的传送聚气秘杖(33/33发)】并存入大箱子！', 'gold');
    renderAll();
  },

};
