/**
 * Horadric Crafting (FP Semi-Deterministic Reforge, Vaal Worldstone Corruption),
 * Horadric Cube 1d6 Socketing, Caster/Blood Orange Crafting, 10x4 Charm Matrix & Gheed Black-Market Gambling.
 * 100% Zero-DOM Pure TypeScript.
 */
import {
  BASES, RUNES, RUNE_MAP, UNIQUES, SET_ITEMS, SET_FAMILIES, AFFIX_POOL,
  getUniqueGrailRarityTier, getSetGrailRarityTier, rollWeightedUniqueFromPool, rollWeightedSetFromPool,
  CLAW_BASE_IDS, MASTERY_DAMAGE_PROFILES, MASTERY_DEFS, formatStatLine
} from '../data';
import { Game } from '../state';
import type { ItemEntity } from '../types';
import { SoundFx, StageBridge, showToast, pushLog, renderAll, renderInventoryView, getUiHooks } from '../ports';
import { randInt, uid, calcAlvl, shuffleArrayUniform } from '../formulas/animBreakpoints';
import {
  syncLiveVitalsToAggregatedCaps, getActiveMasteryKey, getActiveDamageProfile,
  getGrailBonuses, ensureSlotQuestRewards, getItemAllowedClasses
} from '../formulas/statsAndPierce';
import {
  finalizeItemDefenseAndDamage, getUsedSocketCount, createItemFromUnique,
  createItemFromSet, createRareItem, isT0DropItem
} from './itemFactory';
import { ChronicleRuntime } from '../v4/hostSession/shellRuntimeFacadeV4';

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
  const bIdx = Game.bag.findIndex((x: ItemEntity) => x && x.uid === itemUid);
  if (bIdx >= 0) return { item: Game.bag[bIdx], loc: 'bag', idx: bIdx };
  const sIdx = Game.stash.findIndex((x: ItemEntity) => x && x.uid === itemUid);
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

export function isCraftableRareOrOrange(item: ItemEntity | null) {
  return Boolean(item && (item.quality === 'rare' || item.quality === 'crafted'));
}


export function runFpCraft(_itemUid: string, _mode?: string): void {}
export function corruptWithWorldstone(_itemUid: string): void {}
export function runWorldstoneCorrupt(_itemUid: string): void {}

type Charm = {
  uid: string; name: string; short: string; w: number; h: number; color: string; desc: string;
  stats: { skills?: number; [key: string]: number | string | boolean | undefined }; uniqueGroup?: string; sunderType?: string;
  locked?: boolean; ilvl?: number; rollQualityPct?: number; isPerfect?: boolean;
};
type PlacedCharm = { charm: Charm; col: number; row: number; uniqueGroup?: string };
type CharmCell = null | { kind: 'cube' } | { kind: 'charm'; charm: Charm; isHead: boolean };
type CharmSlot = {
  seasonId?: string; level?: number; primaryMastery: string; slotId: string; sunderEnabled?: boolean;
  charmState?: { carriesCubeInBag: boolean; placedCharms: PlacedCharm[] };
};
type CharmRealm = { realmKey?: string; reserveCharms?: Charm[]; materials?: Record<string, number> };

export const Stage6Runtime = {
  carriesCubeInBag: true,
  placedCharms: [] as PlacedCharm[],
  reserveCharms: [] as Charm[],
  lastCraftedAmulet: null,

  buildDefaultPlacedCharmsForSlot(sl: CharmSlot) {
    const isPure = !sl || (sl.seasonId || 'standard').startsWith('pioneer') || (sl.level || 85) < 70;
    if (isPure) {
      // 纯净零遗产 Lv.1 开荒：背包无预设暗金火炬/毁灭/破免板，真正白手起家通过战斗与粉尘鉴定收集！
      return [];
    }
    const mName = (typeof MASTERY_DEFS !== 'undefined' && MASTERY_DEFS[sl.primaryMastery]) ? MASTERY_DEFS[sl.primaryMastery].name : '专精';
    const list: PlacedCharm[] = [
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

  buildDefaultReserveCharmsForRealm(realmObj: CharmRealm): Charm[] {
    if (!realmObj || (realmObj.realmKey || '').includes('pioneer')) return [];
    return [
      { uid: 'ch_sk2', name: '专精技能肉板 #2 (+1技/+39命)', short: '技能GC', w: 1, h: 3, color: 'bg-amber-950/80 border-amber-500/70 text-amber-200', stats: { skills: 1, life: 39 }, desc: '1×3 超大板：+1 主专精技能，+39 生命' },
      { uid: 'ch_sk3', name: '机运大板 (+1技/+12%FHR)', short: 'FHR大板', w: 1, h: 3, color: 'bg-amber-950/80 border-amber-500/70 text-amber-200', stats: { skills: 1, fhr: 12 }, desc: '1×3 超大板：+1 主专精技能，+12% FHR' },
      { uid: 'ch_sc_mf', name: '好运小符 (+7%MF/+11%电抗)', short: '7MF/电', w: 1, h: 1, color: 'bg-teal-950/80 border-teal-500/70 text-teal-200', stats: { mf: 7, lightRes: 11 }, desc: '1×1 小符：+7% MF，+11% 电抗' }
    ];
  },

  restoreCharmStateForSlot(sl: CharmSlot, realmObj: CharmRealm) {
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

    const keptReserve: Charm[] = [];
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

  buildGridMap(this: { carriesCubeInBag: boolean; placedCharms: PlacedCharm[] }, includeCube = this.carriesCubeInBag) {
    const grid: CharmCell[][] = Array.from({ length: 4 }, () => Array.from({ length: 10 }, () => null));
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
        else if (activeSl.charBuild?.secMode !== 'class_expertise' && s.torchMastery === activeSl.secondaryMastery) agg.skills += Math.max(1, (s.skills || 3) - 1);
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

  applyCharmBonusesToHero(st: Record<string, number>) {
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

  unequipCharmToReserve(charmUid: string) {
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

  autoPlaceFromReserve(charmUid: string) {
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

  generateProceduralCharm(forcedHeight: number | null = null, ilvlOpt: number | null = null, gcCubeBonus = false) {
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

  salvageReserveCharm(charmUid: string) {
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
    const kept: Charm[] = [];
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

  canRerollGrandCharm(ch: Charm | null) {
    return !!ch && !ch.locked && !ch.uniqueGroup && ch.w === 1 && ch.h === 3;
  },
  rerollGrandCharmInReserve(charmUid: string) {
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

  executeCubeSocketRoll(): void {},
  executeLarzukQuestSocket(): void {},
};

export const GheedGambleRuntime: any = {
  lastGambledItems: [],
  lastGambleSummary: null,
  lastBlueAmuletIlvl: null,
  autoSalvageTrash: false,
};
