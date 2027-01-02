import { purgeDeletedHeroRealmStateV48 } from './realmEncounterStateV42.js';
import { clearRealmLiveCacheForDeletedSlotV48, restoreLiveRealmV42 } from './realmLiveRuntimeV42.js';
/**
 * PerpetualDusk V4 · Pure Zero-DOM Chronicle Live Game Hydrator, Capture & Roster Mutation Engine
 * Bridges active slot / realm / item ledger snapshots to and from the live Game state.
 */

import { MERC_ARCHETYPES } from '../../data/index.js';
import {
  buildDefaultGambitsForMastery,
  ensureSlotDifficultyFields,
  ensureValidMercStance,
  getHeroAggregatedStats,
  getMercAggregatedStats,
} from '../../formulas/statsAndPierce.js';
import { GheedGambleRuntime, Stage6Runtime } from '../../items/craftingAndCube.js';
import { getUiHooks, renderAll, showToast, SoundFx } from '../../ports.js';
import { Game } from '../../state.js';
import { decodeAndValidateChronicleArchiveV4 } from './shellArchiveCodecV4.js';
import { repairDuplicateHostSlotsV43 } from './slotIdentityRepairV43.js';
import {
  bindLiveActiveBeltSlotV491,
  captureLiveBeltToSlotIfBoundV491,
  musterSlotBeltAtCampV491,
  projectSlotBeltToCombatV491,
} from './beltPersistenceV491.js';
import { ensureSlotExpeditionRunV491, startNewExpeditionDagRunV491 } from './expeditionBossAndRepeatV491.js';
import { getRegisteredV41SessionForHostV4, setExpectedHostV41CoordinateV4 } from './v41SingleSourceBridgeV4.js';
import { applyV491OfflineQualificationMigrationOnce } from './offlineQualificationV42.js';
import { syncSlotCharBuildV2 } from './shellMasteryProjectionV4.js';
import { ItemProcRuntime, Stage7Runtime } from './shellStage7And8FacadeV4.js';
import { resetBeltPotionUseV4 } from './shellBeltPotionsV4.js';
import { resetMercRescueV4 } from './shellMercRescueV4.js';
export const EMPTY_EQUIPPED_TEMPLATE_V4 = Object.freeze({
  weapon: null, helm: null, armor: null, shield: null,
  alt_weapon: null, alt_shield: null, amulet: null, belt_eq: null,
  gloves: null, boots: null, ring: null, ring_2: null,
  merc_weapon: null, merc_helm: null, merc_armor: null,
});

export function applyEmptyLiveGameResetV4(): void {
  setExpectedHostV41CoordinateV4(null);
  Game.paused = true;
  getUiHooks().syncPauseButtonUI(true, true);
  Game.sunderEnabled = false;
  Game.equipped = { ...EMPTY_EQUIPPED_TEMPLATE_V4 };
  Game.bag = [];
  Game.stash = [];
  Game.drawer.runes = {};
  Game.drawer.jewels = {};
  Game.drawer.customJewels = [];
  Game.drawer.materials = { gold: 0, arcane_dust: 0, blacksmith_shard: 0, worldstone_shard: 0, eternal_ember: 0 };
  Game.grail.uniques = new Set();
  Game.grail.sets = new Set();
  Game.grail.runewords = new Set();
  Game.grail.runes = new Set();
  Stage6Runtime.carriesCubeInBag = true;
  Stage6Runtime.placedCharms = [];
  Stage6Runtime.reserveCharms = [];
  const st0 = getHeroAggregatedStats();
  const mSt0 = getMercAggregatedStats();
  Game.combat.hero.maxHp = st0.maxHp;
  Game.combat.hero.hp = st0.maxHp;
  Game.combat.hero.maxMana = st0.maxMana;
  Game.combat.hero.mana = st0.maxMana;
  Game.combat.merc.maxHp = mSt0.maxHp;
  Game.combat.merc.hp = mSt0.maxHp;
  Game.combat.merc.reviveTicks = 0;
  resetBeltPotionUseV4(Game.combat);
  resetMercRescueV4(Game.combat);
  bindLiveActiveBeltSlotV491(null, Game.combat);
  Game.combat.belt = { rejuv: 4, heal: 4, mana: 4 };
  Game.combat.enemies = [];
}

type ShellItemLedger = Record<string, { ownerScope: string; _inLockbox?: boolean }>;

export function hydrateRealmAndLedgerIntoGameV4(sl: any, realmObj: any, itemsLedger: ShellItemLedger): void {
  const rKey = `${sl.realm}:${sl.seasonId || 'standard'}`;
  Game.filter = realmObj.lootFilter ? { ...Game.filter, ...realmObj.lootFilter } : Game.filter;
  Game.drawer.runes = { ...(realmObj.runes || {}) };
  Game.drawer.jewels = { ...(realmObj.jewels || {}) };
  Game.drawer.customJewels = JSON.parse(JSON.stringify(realmObj.customJewels || []));
  Game.drawer.materials = {
    gold: Number(realmObj.materials?.gold ?? 0),
    arcane_dust: Number(realmObj.materials?.arcane_dust ?? 0),
    blacksmith_shard: Number(realmObj.materials?.blacksmith_shard ?? 0),
    worldstone_shard: Number(realmObj.materials?.worldstone_shard ?? 0),
    eternal_ember: Number(realmObj.materials?.eternal_ember ?? 0),
  };
  Game.grail.uniques = new Set(realmObj.grailUniques || []);
  Game.grail.sets = new Set(realmObj.grailSets || []);
  Game.grail.runewords = new Set(realmObj.grailRunewords || []);
  Game.grail.runes = new Set(realmObj.grailRunes || []);
  Game.atlasPoints = Number(realmObj.atlasPoints || 0);
  Game.atlasRanks = { at_tz_surge: 0, at_rune_echo: 0, at_worldstone: 0, at_pack_size: 0, ...(realmObj.atlasRanks || {}) };
  Stage6Runtime.carriesCubeInBag = sl.charmState ? Boolean(sl.charmState.carriesCubeInBag) : true;
  Stage6Runtime.placedCharms = JSON.parse(JSON.stringify(sl.charmState?.placedCharms || []));
  Stage6Runtime.reserveCharms = JSON.parse(JSON.stringify(realmObj.reserveCharms || []));
  if (realmObj.pandemonium) {
    Stage7Runtime.keys = { terror: 0, hate: 0, destruction: 0, ...(realmObj.pandemonium.keys || {}) };
    Stage7Runtime.organs = { horn: 0, eye: 0, brain: 0, ...(realmObj.pandemonium.organs || {}) };
    Stage7Runtime.essences = { twisted: 0, charged: 0, burning: 0, festering: 0, ...(realmObj.pandemonium.essences || {}) };
    Stage7Runtime.absolutionTokens = Number(realmObj.pandemonium.absolutionTokens || 0);
    Stage7Runtime.despairSigils = Number(realmObj.pandemonium.despairSigils || 0);
    Stage7Runtime.worldEventPct = Number(realmObj.pandemonium.worldEventPct || 0);
  }
  Game.equipped = { ...EMPTY_EQUIPPED_TEMPLATE_V4 };
  Game.bag = [];
  Game.stash = [];
  const eqPrefix = `char:${sl.slotId}:equipped:`;
  for (const item of Object.values(itemsLedger)) {
    if (!item || typeof item.ownerScope !== 'string') continue;
    if (item.ownerScope.startsWith(eqPrefix)) {
      const part = item.ownerScope.slice(eqPrefix.length);
      if (part in Game.equipped) (Game.equipped as any)[part] = item;
    } else if (item.ownerScope === `char:${sl.slotId}:lockbox`) {
      item._inLockbox = true;
      Game.bag.push(item);
    } else if (item.ownerScope === `char:${sl.slotId}:dirty_bag`) {
      item._inLockbox = false;
      Game.bag.push(item);
    } else if (item.ownerScope === `shared:${rKey}:stash`) {
      item._inLockbox = false;
      Game.stash.push(item);
    }
  }
}

export function captureLiveGameIntoSlotAndRealmV4(
  sl: any,
  realmObj: any,
  itemsLedger: ShellItemLedger,
  registerItem: (item: any, realmKey: string, ownerScope: string) => void,
): void {
  const rKey = `${sl.realm}:${sl.seasonId || 'standard'}`;
  sl.playersCount = Game.playersCount || 1;
  sl.activeWeaponSet = Game.activeWeaponSet || 1;
  sl.sunderEnabled = Boolean(Game.sunderEnabled);
  sl.mercType = Game.mercType;
  sl.mercAura = Game.mercAura;
  captureLiveBeltToSlotIfBoundV491(sl, Game.combat);
  sl.charmState = {
    carriesCubeInBag: Boolean(Stage6Runtime.carriesCubeInBag),
    placedCharms: JSON.parse(JSON.stringify(Stage6Runtime.placedCharms || [])),
  };
  realmObj.reserveCharms = JSON.parse(JSON.stringify(Stage6Runtime.reserveCharms || []));
  realmObj.lootFilter = { ...Game.filter };
  realmObj.runes = { ...Game.drawer.runes };
  realmObj.jewels = { ...(Game.drawer.jewels || {}) };
  realmObj.customJewels = JSON.parse(JSON.stringify(Game.drawer.customJewels || []));
  realmObj.materials = { ...Game.drawer.materials };
  realmObj.grailUniques = Array.from(Game.grail.uniques);
  realmObj.grailSets = Array.from(Game.grail.sets || []);
  realmObj.grailRunewords = Array.from(Game.grail.runewords);
  realmObj.grailRunes = Array.from(Game.grail.runes);
  realmObj.atlasPoints = Game.atlasPoints;
  realmObj.atlasRanks = { ...Game.atlasRanks };
  realmObj.pandemonium = {
    ...realmObj.pandemonium,
    keys: { ...Stage7Runtime.keys },
    organs: { ...Stage7Runtime.organs },
    essences: { ...Stage7Runtime.essences },
    absolutionTokens: Stage7Runtime.absolutionTokens || 0,
    despairSigils: Stage7Runtime.despairSigils || 0,
    worldEventPct: Stage7Runtime.worldEventPct || 0,
  };
  for (const [uid, rec] of Object.entries(itemsLedger)) {
    if (!rec || typeof rec.ownerScope !== 'string') continue;
    if (rec.ownerScope.startsWith(`char:${sl.slotId}:`) || rec.ownerScope === `shared:${rKey}:stash`) {
      delete itemsLedger[uid];
    }
  }
  for (const [part, it] of Object.entries<any>(Game.equipped)) {
    if (it) registerItem(it, rKey, `char:${sl.slotId}:equipped:${part}`);
  }
  for (const it of Game.bag) {
    if (it) registerItem(it, rKey, it._inLockbox ? `char:${sl.slotId}:lockbox` : `char:${sl.slotId}:dirty_bag`);
  }
  for (const it of Game.stash) {
    if (it) registerItem(it, rKey, `shared:${rKey}:stash`);
  }
}

export function loadActiveSlotIntoLiveStateV4(
  sl: any,
  realmObj: any,
  itemsLedger: ShellItemLedger,
  onSyncDagAndV4: () => void,
  allSlots?: readonly any[],
): void {
  if (sl && !sl.isStandbyPreview && Array.isArray(allSlots)) {
    const domain = sl.realm === 'hardcore' ? 'expert' : 'normal';
    const peers = allSlots.filter((s: any) => s && !s.isStandbyPreview && s.realm === sl.realm);
    const cand1 = `v41_${domain}_slot_1`;
    const slot1Taken = peers.some((s: any) => s !== sl && s._v41SlotId === cand1);
    const expectedSid = sl._v41SlotId || ((peers.length <= 1 || peers[0] === sl) && !slot1Taken
      ? cand1
      : `v41_${domain}_${String(sl.slotId).replace(/[^a-zA-Z0-9_-]/g, '_')}`);
    if (!sl._v41SlotId) sl._v41SlotId = expectedSid;
    setExpectedHostV41CoordinateV4({ domain, slotId: expectedSid });
  }
  syncSlotCharBuildV2(sl);
  Game.paused = Boolean(sl.isFallenHardcore);
  getUiHooks().syncPauseButtonUI(Game.paused, false);
  ensureSlotDifficultyFields(sl);
  if (sl && !sl.isStandbyPreview) {
    ensureSlotExpeditionRunV491(sl);
    if (!sl.isFallenHardcore && sl.pendingHellD15FinaleReturnV491) {
      sl.pendingHellD15FinaleReturnV491 = null;
      sl.battleTrackMode = 'expedition';
      sl._manualCampHold = true;
      startNewExpeditionDagRunV491(sl, sl.difficulty || 'hell');
      musterSlotBeltAtCampV491(sl, Game.combat, true);
    }
    const v41Live = getRegisteredV41SessionForHostV4();
    const matchedSess = v41Live && v41Live.getSession().slotId === sl._v41SlotId ? v41Live.getSession() : null;
    applyV491OfflineQualificationMigrationOnce(sl, matchedSess as any);
  }
  Game.playersCount = sl.playersCount || 1;
  Game.activeWeaponSet = sl.activeWeaponSet || 1;
  Game.sunderEnabled = Boolean(sl.sunderEnabled);
  Game.mercType = sl.mercType || 'act2_desert';
  Game.mercAura = sl.mercAura || (MERC_ARCHETYPES as any)[Game.mercType]?.stances?.[0]?.[0] || 'might';
  ensureValidMercStance();
  if (!Array.isArray(sl.gambits) || sl.gambits.length === 0) {
    sl.gambits = buildDefaultGambitsForMastery(sl.primaryMastery, sl.realm === 'hardcore', 'balanced');
  }
  Game.gambits = sl.gambits;
  Stage7Runtime.activeSpecialEncounter = null;
  Stage7Runtime.initStage7();
  hydrateRealmAndLedgerIntoGameV4(sl, realmObj, itemsLedger);
  onSyncDagAndV4();
  restoreLiveRealmV42();
  const st = getHeroAggregatedStats();
  const mSt = getMercAggregatedStats();
  Game.combat.hero.maxHp = st.maxHp;
  Game.combat.hero.hp = sl.isFallenHardcore ? 0 : st.maxHp;
  Game.combat.hero.maxMana = st.maxMana;
  Game.combat.hero.mana = st.maxMana;
  Game.combat.merc.maxHp = mSt.maxHp;
  Game.combat.merc.hp = mSt.maxHp;
  resetBeltPotionUseV4(Game.combat);
  resetMercRescueV4(Game.combat);
  bindLiveActiveBeltSlotV491(sl, Game.combat);
  projectSlotBeltToCombatV491(sl, Game.combat);
}

export function resetTransientStageAndGambleOnWipeV4(): void {
  Game.atlasPoints = 0;
  Game.atlasRanks = { at_tz_surge: 0, at_rune_echo: 0, at_worldstone: 0, at_pack_size: 0 };
  Game.logs = [];
  Stage7Runtime.keys = { terror: 0, hate: 0, destruction: 0 };
  Stage7Runtime.organs = { horn: 0, eye: 0, brain: 0 };
  Stage7Runtime.essences = { twisted: 0, charged: 0, burning: 0, festering: 0 };
  Stage7Runtime.absolutionTokens = 0;
  Stage7Runtime.despairSigils = 0;
  Stage7Runtime.worldEventPct = 0;
  Stage7Runtime.activeSpecialEncounter = null;
  GheedGambleRuntime.lastGambledItems = [];
  GheedGambleRuntime.lastGambleSummary = null;
  GheedGambleRuntime.lastBlueAmuletIlvl = null;
  ItemProcRuntime.totalProcTriggers = 0;
}

export async function executeImportArchiveOnChronicleV4(cr: any, rawStr: string): Promise<boolean> {
  const parsed = decodeAndValidateChronicleArchiveV4(rawStr);
  if (!parsed.ok) {
    showToast((parsed as { readonly reason: string }).reason, 'error');
    return false;
  }
  if (cr.hasActiveCharacter()) cr.captureLiveGameIntoActiveSlot();
  const previous = { slots: cr.slots, realms: cr.realms, itemsLedger: cr.itemsLedger,
    activeSlotId: cr.activeSlotId, lastCrc32: cr.lastCrc32 };
  try {
    cr.slots = parsed.data.slots;
    cr.realms = parsed.data.realms;
    cr.itemsLedger = parsed.data.itemsLedger;
    cr.activeSlotId = parsed.data.activeSlotId;
    repairDuplicateHostSlotsV43(cr);
    cr.loadSlotIntoLiveGame(cr.activeSlotId, true);
    if (!await cr.flushToIdb(false)) throw new Error('存档写入失败');
  } catch {
    Object.assign(cr, previous);
    cr.loadSlotIntoLiveGame(cr.activeSlotId, true);
    showToast('导入或写入失败，已保留原存档', 'error');
    return false;
  }
  cr.renderExpeditionAndSlotsUI?.();
  getUiHooks().renderArchiveModalIfOpen();
  renderAll();
  showToast(`已成功导入编年史存档（共 ${cr.slots.length} 位先驱 · CRC32 ${parsed.data.crc}）！`, 'gold');
  return true;
}

export async function executeWipeAllOnChronicleV4(cr: any): Promise<boolean> {
  const wiped = await cr.getStorageAdapter().wipeAll();
  if (!wiped) {
    showToast('清空存档被拒绝或写入失败，已保留原现场', 'error');
    return false;
  }
  cr.lastCrc32 = '';
  cr.armedDeleteSlotId = null;
  cr.armedPureReset = false;
  cr.unclaimedOfflineSeconds = 0;
  cr.offlineAck = {};
  cr.lastLiveHeartbeatAtMs = 0;
  cr.slots = [];
  cr.realms = {};
  cr.itemsLedger = {};
  cr.activeSlotId = '';
  resetTransientStageAndGambleOnWipeV4();
  cr.loadSlotIntoLiveGame('', true);
  await cr.flushToIdb(true);
  getUiHooks().hideModalById('wipeAllChronicleModal');
  getUiHooks().openCampfireHall();
  cr.renderExpeditionAndSlotsUI?.();
  renderAll();
  SoundFx.corruptSlam(false);
  showToast('已彻底清空全部存档！所有角色、仓库、通货与图鉴均已归零。', 'gold');
  return true;
}

export function executeSafeDeleteSlotOnChronicleV4(cr: any, targetSlotId: string, afterUiRefresh?: () => void): Promise<boolean> | void {
  if (!targetSlotId || targetSlotId === '__standby_preview__') return;
  if (cr.armedDeleteSlotId !== targetSlotId) {
    cr.armedDeleteSlotId = targetSlotId;
    cr.renderExpeditionAndSlotsUI?.();
    if (afterUiRefresh) afterUiRefresh();
    renderAll();
    const target = cr.slots.find((s: any) => s?.slotId === targetSlotId);
    const others = cr.slots.filter((s: any) => s && !s.isStandbyPreview && s !== target);
    const warning = !others.length ? '删除全档最后一个角色将重置全部存档。'
      : !others.some((s: any) => (s.realm === 'hardcore') === (target?.realm === 'hardcore'))
        ? '删除同域最后一个角色将清空该域仓库与圣杯。' : '需保留装备请先手动存放至仓库。';
    showToast(`再次点击【确认删?】将永久移除该角色、随身装备与个人钱包。${warning}`, 'warn');
    return;
  }
  cr.armedDeleteSlotId = null;
  const v41Del = getUiHooks().deleteSingleHeroEverywhere;
  if (typeof v41Del === 'function') {
    return v41Del(targetSlotId).then((ok) => {
      cr.renderExpeditionAndSlotsUI?.();
      if (afterUiRefresh) afterUiRefresh();
      if (cr.slots.length === 0) getUiHooks().hideModalById('archiveManagerModal');
      renderAll();
      return ok;
    });
  }
  repairDuplicateHostSlotsV43(cr);
  cr.captureLiveGameIntoActiveSlot();
  const targetIdx = cr.slots.findIndex((s: any) => s && s.slotId === targetSlotId);
  if (targetIdx < 0) return;
  const target = cr.slots[targetIdx];
  const rKey = `${target.realm}:${target.seasonId || 'standard'}`;
  for (const [uid, rec] of Object.entries<any>(cr.itemsLedger)) {
    if (rec?.ownerScope?.startsWith(`char:${targetSlotId}:`)) {
      rec._inLockbox = false;
      rec.ownerScope = `shared:${rKey}:stash`;
    }
    if (!rec?.uid) delete cr.itemsLedger[uid];
  }
  cr.slots.splice(targetIdx, 1);
  purgeDeletedHeroRealmStateV48(cr.realms, target, cr.slots);
  clearRealmLiveCacheForDeletedSlotV48(target.slotId, target._v41SlotId);
  cr.activeSlotId = cr.slots[0]?.slotId ?? '';
  cr.loadSlotIntoLiveGame(cr.activeSlotId, true);
  void cr.flushToIdb(true);
  cr.renderExpeditionAndSlotsUI?.();
  if (afterUiRefresh) afterUiRefresh();
  renderAll();
  if (cr.slots.length === 0) {
    getUiHooks().hideModalById('archiveManagerModal');
    getUiHooks().openCampfireHall();
  }
}
