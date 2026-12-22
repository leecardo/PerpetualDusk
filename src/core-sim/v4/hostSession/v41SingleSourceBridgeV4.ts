/**
 * PerpetualDusk V4.1 · Single-Source Host Paper Doll, Combat Stats, Progression, Loot Filter & Offline Bridge
 * Pure Zero-DOM module connecting `V41LiveSession` directly to `Game.equipped`, `Game.bag`, `Game.stash`,
 * `getHeroAggregatedStats`, `getMercAggregatedStats`, `shellLiveCombatDriverV4`, and `simulateOfflineTwoHours`.
 */

import { getUiHooks, pushLog, renderAll, SoundFx, StageBridge } from '../../ports.js';
import { Game } from '../../state.js';
import {
  HERO_EQUIP_SLOTS_V41,
  MERC_EQUIP_SLOTS_V41,
  type DifficultyTierV4,
  type EquipmentInstanceV41,
  type HeroEquipSlotV41,
  type ItemBaseCategoryV41,
  type ItemRarityV41,
  type MercEquipSlotV41,
  type WaveLootContextV42,
} from '../contracts/index.js';
import type { IV41StorageAdapter } from '../../../storage-adapter/v41/typesV41.js';
import { getTzLevelCapV42, resolveWaypointLevelsV42 } from './waypointAndRealmCatalogV42.js';
import { ALL_36_RUNEWORDS_V41 } from '../itemization/runewordsV41.js';
import {
  BAG_CAPACITY_V41,
  isEquipmentStorageFullV41,
  FORMAL_CATALOG_V41,
  getEndgameCatalogEntryByIdV41,
  getFormalGemByIdV41,
  getFormalRuneByIdV41,
  projectMercenaryStatsV41,
  type ItemCatalogLookupV41,
  type V41LiveSession,
} from '../itemization/index.js';
import { EMPTY_EQUIPPED_TEMPLATE_V4 } from './shellChronicleStateSyncV4.js';
import {
  applyV41FullOverlayToHeroStatsV4,
  applyV41HeroIncomingHitDefenseV4,
  computeV41AwareHeroSkillHitV4,
} from './v41BridgeCombatProjectionV4.js';
import { computeSyncedV4BuildFromHostSlotV4 } from './v41BuildSyncHelperV4.js';
import {
  clearV41SettlementFailureV4,
  enqueueTrackedSettlementV4,
  getV41SettlementFailureV4,
  waitForV41SettlementDrainV4,
} from './shellLeaseRuntimeHooksV4.js';
import { bindV41SessionAccessorForLiveWorldV4 } from './v4LiveSession.js';

let _registeredV41Session: V41LiveSession | null = null;
let _registeredV41StorageAdapter: IV41StorageAdapter | null = null;
let _expectedHostV41Coord: { readonly domain: string; readonly slotId: string } | null = null;

export function setExpectedHostV41CoordinateV4(coord: { readonly domain: string; readonly slotId: string } | null): void {
  _expectedHostV41Coord = coord;
}

function getAlignedV41SessionV4(): V41LiveSession | null {
  if (!_registeredV41Session) return null;
  if (!_expectedHostV41Coord) return _registeredV41Session;
  const s = _registeredV41Session.getSession();
  return s.domain === _expectedHostV41Coord.domain && s.slotId === _expectedHostV41Coord.slotId
    ? _registeredV41Session
    : null;
}

export {
  BAG_CAPACITY_V41,
  isEquipmentStorageFullV41,
  applyV41FullOverlayToHeroStatsV4,
  applyV41HeroIncomingHitDefenseV4,
  computeV41AwareHeroSkillHitV4,
  waitForV41SettlementDrainV4,
  getV41SettlementFailureV4,
  clearV41SettlementFailureV4,
};

export const HERO_SLOT_LABELS_ZH_V41: Readonly<Record<HeroEquipSlotV41, string>> = Object.freeze({
  mainHand: '主手兵刃',
  offHand: '副手盾匣',
  helm: '头冠',
  bodyArmor: '胸甲',
  gloves: '护手',
  belt: '腰带',
  boots: '战靴',
  amulet: '护符',
  ringLeft: '左戒',
  ringRight: '右戒',
});

export const MERC_SLOT_LABELS_ZH_V41: Readonly<Record<MercEquipSlotV41, string>> = Object.freeze({
  mercWeapon: '随从武器',
  mercOffHand: '随从副手',
  mercHelm: '随从头盔',
  mercArmor: '随从胸甲',
});

export const RARITY_LABELS_ZH_V41: Readonly<Record<ItemRarityV41, string>> = Object.freeze({
  normal: '灰白底材',
  magic: '魔法蓝装',
  rare: '稀有亮金',
  crafted: '赫拉迪姆橙装',
  monster_infrequent: '秘境特绿',
  set: '传世绿套',
  unique: '传世暗金',
  runeword: '符文之语',
});

const HERO_SLOT_TO_HOST: Readonly<Record<HeroEquipSlotV41, string>> = Object.freeze({
  mainHand: 'weapon', offHand: 'shield', helm: 'helm', bodyArmor: 'armor',
  gloves: 'gloves', belt: 'belt_eq', boots: 'boots', amulet: 'amulet',
  ringLeft: 'ring', ringRight: 'ring_2',
});

const MERC_SLOT_TO_HOST: Readonly<Record<MercEquipSlotV41, string>> = Object.freeze({
  mercWeapon: 'merc_weapon', mercOffHand: 'merc_shield', mercHelm: 'merc_helm', mercArmor: 'merc_armor',
});

const CATEGORY_TO_PAPERDOLL_BASE: Readonly<Record<ItemBaseCategoryV41, string>> = Object.freeze({
  one_hand_sword: 'phase_blade', one_hand_axe: 'dimensional_blade', scepter: 'flail',
  claw: 'runic_talons', dagger: 'wrist_blade', two_hand_sword: 'colossus_blade',
  two_hand_mace: 'elder_feral_staff', polearm: 'primal_thunder_halberd', bow: 'hydra_bow',
  heavy_crossbow: 'repeater_xbow', hand_crossbow: 'inquisitor_hand_xbow', quiver: 'bladed_quiver',
  javelin: 'titan_matriarch_jav', throwing_knife: 'wrist_blade', throwing_axe: 'knout',
  wand: 'oaken_wand', staff: 'elder_feral_staff', caster_focus: 'dimensional_shard',
  light_shield: 'kite_shield', round_shield: 'round_shield', tower_shield: 'monarch',
  light_boot: 'battle_boots', iron_boot: 'myrmidon_greaves', heavy_helm: 'corona',
  spirit_crown: 'diadem', body_armor: 'archon_plate', gloves: 'vampirebone_gloves',
  belt: 'spiderweb_sash', amulet: 'amulet_base', ring: 'ring_base',
});

export function registerActiveV41SessionForHostV4(session: V41LiveSession | null): void {
  _registeredV41Session = session;
  _expectedHostV41Coord = session ? { domain: session.getSession().domain, slotId: session.getSession().slotId } : null;
  bindV41SessionAccessorForLiveWorldV4(getAlignedV41SessionV4);
  if (session) projectV41LoadoutToHostGameV4(session);
}

export function getRegisteredV41SessionForHostV4(): V41LiveSession | null {
  return _registeredV41Session;
}

export function registerActiveV41StorageAdapterForHostV4(adapter: IV41StorageAdapter | null): void {
  _registeredV41StorageAdapter = adapter;
}

export function getRegisteredV41StorageAdapterForHostV4(): IV41StorageAdapter | null {
  return _registeredV41StorageAdapter;
}

export function formatEquipmentDisplayNameV41(
  item: EquipmentInstanceV41,
  catalog: ItemCatalogLookupV41 = FORMAL_CATALOG_V41,
): string {
  const base = catalog.getBaseById(item.baseId);
  const baseName = base?.label ?? item.baseId;
  if (item.activeRunewordId) {
    const rw = ALL_36_RUNEWORDS_V41.find((r) => r.runewordId === item.activeRunewordId);
    return `符语【${rw?.label ?? item.activeRunewordId}】·${baseName}`;
  }
  const catEntry = getEndgameCatalogEntryByIdV41(item.catalogRefId);
  if (catEntry) return item.isNaturalT0 ? `★T0 ${catEntry.label}` : catEntry.label;
  const prefix =
    item.rarity === 'crafted' ? '橙铸·' : item.rarity === 'rare' ? '亮金·' :
    item.rarity === 'magic' ? '魔化·' : item.rarity === 'monster_infrequent' ? '特绿·' : '';
  return `${item.isNaturalT0 ? '★T0 ' : ''}${prefix}${baseName}`;
}

function mapRarityToHostQuality(rarity: ItemRarityV41): string {
  return rarity === 'monster_infrequent' ? 'set' : rarity;
}

function makePaperDollItemProxy(item: EquipmentInstanceV41, hostSlot: string, catalog: ItemCatalogLookupV41): Record<string, unknown> {
  const base = catalog.getBaseById(item.baseId);
  const cat = base?.category ?? 'one_hand_sword';
  let mappedBaseId = CATEGORY_TO_PAPERDOLL_BASE[cat] ?? 'phase_blade';
  if (cat === 'caster_focus' && hostSlot === 'shield') mappedBaseId = 'cantor_trophy';
  if (hostSlot === 'merc_weapon') mappedBaseId = 'giant_thresher';
  if (hostSlot === 'merc_helm') mappedBaseId = 'demonhead_merc';
  if (hostSlot === 'merc_armor') mappedBaseId = 'merc_archon';

  const basePhys = base?.basePhys ?? 14;
  const minDmg = Math.max(4, Math.round(basePhys * 0.78));
  const maxDmg = Math.max(minDmg + 4, Math.round(basePhys * 1.24));
  return {
    uid: item.itemUid, _v41ItemUid: item.itemUid, baseId: mappedBaseId, v41BaseId: item.baseId,
    displayName: formatEquipmentDisplayNameV41(item, catalog),
    quality: mapRarityToHostQuality(item.rarity), v41Rarity: item.rarity,
    identified: true, ethBroken: false, locked: item.locked, _inLockbox: item.locked, corrupted: item.corrupted,
    activeRunewordId: item.activeRunewordId, sockets: item.sockets.length, maxSockets: item.maxSockets,
    ilvl: item.itemLevel, defense: base?.baseArmor ?? 0, dmgMin: minDmg, dmgMax: maxDmg,
    weaponDamage: [minDmg, maxDmg], modifiers: [],
  };
}

const containerProjectionsV41 = new WeakMap<
  readonly EquipmentInstanceV41[],
  { catalog: ItemCatalogLookupV41; slot: string; proxies: Record<string, unknown>[] }
>();

function projectContainerV41(items: readonly EquipmentInstanceV41[], slot: string, catalog: ItemCatalogLookupV41) {
  const cached = containerProjectionsV41.get(items);
  if (cached?.catalog === catalog && cached.slot === slot) return cached.proxies;
  const proxies = items.map((it) => makePaperDollItemProxy(it, slot, catalog));
  containerProjectionsV41.set(items, { catalog, slot, proxies });
  return proxies;
}

const EMPTY_CONTAINER_V41: readonly EquipmentInstanceV41[] = [];

export function projectV41LoadoutToHostGameV4(v41Opt?: V41LiveSession | null): void {
  const v41 = v41Opt ?? getAlignedV41SessionV4();
  if (!v41) return;
  const sess = v41.getSession();
  const snap = v41.getCompiledLoadout();
  const catalog = v41.getCatalog();
  const activeHero = new Set(snap.heroWear.activeSlots);
  const activeMerc = new Set(snap.mercWear.activeSlots);

  const nextEquipped: Record<string, unknown> = { ...EMPTY_EQUIPPED_TEMPLATE_V4 };
  for (const s of HERO_EQUIP_SLOTS_V41) {
    const it = sess.equippedBySlot[s];
    if (it && activeHero.has(s)) nextEquipped[HERO_SLOT_TO_HOST[s]] = makePaperDollItemProxy(it, HERO_SLOT_TO_HOST[s], catalog);
  }
  for (const ms of MERC_EQUIP_SLOTS_V41) {
    const it = sess.mercEquippedBySlot[ms];
    if (it && activeMerc.has(ms)) nextEquipped[MERC_SLOT_TO_HOST[ms]] = makePaperDollItemProxy(it, MERC_SLOT_TO_HOST[ms], catalog);
  }
  Game.equipped = nextEquipped as any;
  Game.bag = projectContainerV41(sess.inventory, 'bag', catalog) as typeof Game.bag;
  Game.stash = projectContainerV41(sess.stash ?? EMPTY_CONTAINER_V41, 'stash', catalog) as typeof Game.stash;
  Game.sunderEnabled = snap.sunderElements.length > 0;
  Game.drawer.materials.gold = sess.wallet.gold;
  Game.drawer.materials.arcane_dust = sess.wallet.arcaneDust;
  Game.drawer.materials.blacksmith_shard = sess.wallet.forgeShards;
  Game.drawer.materials.eternal_ember = sess.wallet.worldstoneEmbers;
}

export function overlayV41StatsOntoHeroAggregatedV4(st: Record<string, unknown>): void {
  const v41 = getAlignedV41SessionV4();
  if (!v41) return;
  applyV41FullOverlayToHeroStatsV4(st, v41.getSession(), v41.getCompiledLoadout());
}

export function overlayV41StatsOntoMercAggregatedV4(st: Record<string, unknown>): void {
  const v41 = getAlignedV41SessionV4();
  if (!v41) return;
  const sess = v41.getSession();
  const mercProj = projectMercenaryStatsV41({
    mercLevel: sess.build.level, mercEquippedBySlot: sess.mercEquippedBySlot, catalog: v41.getCatalog(),
  });
  st.maxHp = Math.max(150, mercProj.maxLife);
  st.defense = mercProj.liveArmor;
  st.fire_resist = Math.round(mercProj.resistances[1]);
  st.cold_resist = Math.round(mercProj.resistances[2]);
  st.lightning_resist = Math.round(mercProj.resistances[3]);
  st.poison_resist = Math.round(mercProj.resistances[4]);
  st.magic_resist = mercProj.resistances[5];
  st.v41Res = mercProj.resistances;
  st.v41PhysDr = mercProj.physDrPct;
  st.v41PhysVuln = mercProj.physVuln;
  st.v41BlockHeal = mercProj.onBlockHealFlat;
  st.damage_reduced_pct = Math.round(mercProj.physDrPct * 100);
  st.dmg = [Math.round(mercProj.weaponEffectivePhys * 0.85), Math.round(mercProj.weaponEffectivePhys * 1.18)];
  st.v41EstimatedDps = mercProj.estimatedDps;
  st.v41HitDamage = mercProj.weaponEffectivePhys;
  st.v41AttackFrames = mercProj.attackFrames;
  st.v41BlockPct = Math.round(mercProj.blockChance * 100);
  st.v41AllyAuraCount = mercProj.allyAuraCount;
}

function enqueueSettlement(work: () => Promise<void>, label = 'v41_settlement'): Promise<boolean> {
  return enqueueTrackedSettlementV4(label, work);
}

// Serialize with progression so a level-up cannot plan against a pre-payment revision.
export function commitMercBuybackV4(v41: V41LiveSession) {
  let buybackRes: Awaited<ReturnType<V41LiveSession['commitIntent']>> | null = null;
  const run = enqueueSettlement(async () => {
    const expectedRev = v41.getSession().rev;
    buybackRes = await v41.commitIntent({ kind: 'buyback_merc_v41', expectedRev });
    if (!buybackRes.ok && buybackRes.status !== 'PLAN_REJECTED') {
      throw new Error(buybackRes.errorCode ?? buybackRes.status);
    }
  }, 'merc_buyback');
  return run.then((accepted) => {
    if (buybackRes) return buybackRes;
    return {
      ok: false,
      status: accepted ? 'CRASH_ABORTED' : 'LEASE_CONTENTION',
      errorCode: accepted ? 'BUYBACK_ABORTED' : 'LEASE_OWNER_MISSING_OR_REVOKED',
      committedRev: v41.getSession().rev,
      planned: v41.dryRunIntent({ kind: 'buyback_merc_v41', expectedRev: v41.getSession().rev }),
    };
  });
}

export async function syncV41HeroProgressionFromHostSlotV4(sl: any): Promise<boolean> {
  const v41 = getAlignedV41SessionV4();
  if (!v41 || !sl) return true;
  return enqueueSettlement(() => syncProgression(v41, sl), 'sync_progression');
}

async function syncProgression(v41: V41LiveSession, sl: any): Promise<void> {
  let sess = v41.getSession();
  const commit = async (intent: Parameters<V41LiveSession['commitIntent']>[0]) => {
    const result = await v41.commitIntent(intent);
    if (!result.ok) throw new Error(result.errorCode ?? result.status);
  };

  const cleared: string[] = Array.isArray(sl.clearedDifficulties) ? sl.clearedDifficulties : [];
  if (cleared.includes('nightmare') && !sess.progression.nightmareCleared) {
    await commit({ kind: 'record_difficulty_clear_v41', expectedRev: sess.rev, clearedDifficulty: 'nightmare' });
    sess = v41.getSession();
  }
  if (cleared.includes('hell') && !sess.progression.hellCleared) {
    await commit({ kind: 'record_difficulty_clear_v41', expectedRev: sess.rev, clearedDifficulty: 'hell' });
    sess = v41.getSession();
  }

  const hostDiff: DifficultyTierV4 =
    (sl.hellTormentTier || 0) >= 1 ? 'torment' :
    sl.difficulty === 'hell' ? 'hell' :
    sl.difficulty === 'nightmare' ? 'nightmare' : 'normal';
  const hostName = String(sl.heroName || sess.heroMeta.heroName).trim() || sess.heroMeta.heroName;
  if (hostDiff !== sess.difficulty || hostName !== sess.heroMeta.heroName || sess.inventory.length > BAG_CAPACITY_V41) {
    await commit({ kind: 'sync_host_meta_v41', expectedRev: sess.rev, heroName: hostName, difficulty: hostDiff });
    sess = v41.getSession();
  }

  const { nextBuild, changed } = computeSyncedV4BuildFromHostSlotV4(sl, sess.build);
  if (changed) {
    await commit({
      kind: 'town_update_build',
      expectedRev: sess.rev,
      nextBuild,
      confirmDisableRisk: true,
    });
  }
  if (v41 === _registeredV41Session) projectV41LoadoutToHostGameV4(v41);
}

export function depositAllUnlockedToV41StashFromHostV4(): Promise<boolean> {
  const v41 = _registeredV41Session;
  if (!v41) return Promise.resolve(false);
  return enqueueSettlement(async () => {
    const beforeCnt = v41.getSession().inventory.length;
    const res = await v41.commitIntent({ kind: 'deposit_stash_v41', expectedRev: v41.getSession().rev, allUnlocked: true });
    if (!res.ok) throw new Error(res.errorCode ?? res.status);
    if ((Game as any)?.autoSortOnDeposit !== false) {
      const sortRes = await v41.commitIntent({ kind: 'sort_container_v41', expectedRev: v41.getSession().rev, container: 'stash' });
      if (!sortRes.ok) throw new Error(sortRes.errorCode ?? sortRes.status);
    }
    const moved = Math.max(0, beforeCnt - v41.getSession().inventory.length);
    if (v41 !== _registeredV41Session) return;
    projectV41LoadoutToHostGameV4(v41);
    if (moved > 0) pushLog(`🏛 已将随身 ${moved} 件未锁定战利品转入共享仓库。`, 'text-emerald-300');
    renderAll();
  }, 'deposit_stash');
}

export function readActiveLootFilterV41() {
  const f = (Game as any)?.filter;
  return {
    salvageWhite: f?.ignoreWhite !== false && f?.salvageWhite !== false,
    autoStashValuableBases: f?.autoStashValuableBases !== false,
    autoSortStash: (Game as any)?.autoSortOnDeposit !== false,
    salvageMagic: Boolean(f?.salvageMagic),
    salvageRare: Boolean(f?.salvageLowRare || f?.salvageRare),
  };
}

export function resolveEffectiveZoneAndDropLevelsV4(
  chronicle: any,
  sl: any,
  curr: any,
): { readonly zoneLvl: number; readonly dropLvl: number; readonly isTz: boolean } {
  const tzUnlocked = Boolean(chronicle?.isTerrorZoneUnlockedForSlot?.(sl));
  if (sl?.battleTrackMode === 'waypoint' || curr?.isDirectWaypoint) {
    const res = resolveWaypointLevelsV42({
      waypointId: String(curr?.waypointId || sl?.activeWaypointId || 'wp_a1_crypt'),
      difficulty: sl?.difficulty || 'normal',
      tormentTier: sl?.hellTormentTier || 0,
      heroLevel: sl?.level || 1,
      tzUnlocked,
      activeTerrorAct: chronicle?.activeTerrorAct,
    });
    return { zoneLvl: res.effectiveLevel, dropLvl: res.dropLevel, isTz: res.isTz };
  }
  const heroLvl = Math.max(1, Math.floor(Number(sl?.level || 1)));
  const rawZone = Math.max(1, Math.floor(Number(curr?.lvl || heroLvl)));
  const inTz = tzUnlocked && (curr?.depth || 0) > 0 && ((curr?.act || 1) === chronicle?.activeTerrorAct || curr?.type === 'tz');
  const diffId = String(sl?.difficulty || 'normal');
  const tzCap = diffId === 'hell'
    ? Number(chronicle?.getActiveHellTormentSpec?.(sl)?.tzCap || getTzLevelCapV42(diffId, sl?.hellTormentTier))
    : getTzLevelCapV42(diffId, 0);
  const zoneLvl = inTz ? Math.min(tzCap, Math.max(rawZone, heroLvl + 2)) : rawZone;
  const dropLvl = !inTz && (diffId === 'normal' || diffId === 'nightmare') && zoneLvl > heroLvl + 2
    ? Math.max(1, heroLvl + 2)
    : zoneLvl;
  return { zoneLvl, dropLvl, isTz: inTz };
}

function announceNewlySettledEquipment(
  v41: V41LiveSession,
  dropped: EquipmentInstanceV41,
  autoStashed: boolean,
  newGrailLit: boolean,
  goldGain: number,
): void {
  const name = formatEquipmentDisplayNameV41(dropped, v41.getCatalog());
  const isSet = dropped.rarity === 'set' || dropped.rarity === 'monster_infrequent';
  const isNotable = dropped.rarity !== 'normal' || dropped.sockets.length >= 2;
  if (dropped.rarity === 'unique') SoundFx.uniqueDrop();
  if (isNotable) {
    StageBridge.spawnLootBeam({
      tier: isSet ? 'set' : dropped.rarity === 'crafted' || dropped.rarity === 'runeword' ? 'keystone' : 'unique',
      label: autoStashed ? `${name} [已入库]` : name,
      subTag: RARITY_LABELS_ZH_V41[dropped.rarity],
      itemUid: dropped.itemUid,
      isT0: dropped.isNaturalT0 || newGrailLit,
    });
  }
  if (dropped.isNaturalT0 || newGrailLit) {
    getUiHooks().triggerT0DropCeremony?.({
      tier: isSet ? 'set' : 'unique',
      title: name,
      subTag: dropped.isNaturalT0 ? '★T0 天选神恩圣物降临' : '🏆 160 赫拉迪姆圣杯新藏品首次点亮',
      itemUid: dropped.itemUid,
    });
  }
  if (autoStashed) {
    pushLog(
      `✦ 自动入库：【${name}】(${RARITY_LABELS_ZH_V41[dropped.rarity]} · 物品等级 ${dropped.itemLevel}) 已存入共享仓库 · 金币 +${goldGain}`,
      'text-emerald-300 font-semibold',
    );
  } else {
    pushLog(
      `✦ 战利品掉落：【${name}】(物品等级 ${dropped.itemLevel} · ${RARITY_LABELS_ZH_V41[dropped.rarity]}) · 金币 +${goldGain}`,
      isSet || dropped.rarity === 'unique' ? 'q-unique font-bold' : 'q-rare',
    );
  }
}

import { buildSingleWaveLootIntentV42 } from '../itemization/waveRewardsV41.js';

export function announceCommittedWaveDropsV42(
  v41: V41LiveSession,
  before: ReturnType<V41LiveSession['getSession']>,
  after: ReturnType<V41LiveSession['getSession']>,
  goldGain: number,
): void {
  const prevInvUids = new Set(before.inventory.map((x) => x.itemUid));
  const prevStashUids = new Set((before.stash ?? []).map((x) => x.itemUid));
  const prevGrailIds = new Set(before.grail.discoveredCatalogIds);
  for (const item of after.inventory) {
    if (!prevInvUids.has(item.itemUid)) {
      const lit = Boolean(item.catalogRefId && !prevGrailIds.has(item.catalogRefId) && after.grail.discoveredCatalogIds.includes(item.catalogRefId));
      announceNewlySettledEquipment(v41, item, false, lit, goldGain);
    }
  }
  for (const item of after.stash ?? []) {
    if (!prevStashUids.has(item.itemUid)) {
      const lit = Boolean(item.catalogRefId && !prevGrailIds.has(item.catalogRefId) && after.grail.discoveredCatalogIds.includes(item.catalogRefId));
      announceNewlySettledEquipment(v41, item, true, lit, goldGain);
    }
  }
  for (const [rid, cnt] of Object.entries(after.wallet.runes)) {
    const delta = cnt - (before.wallet.runes[rid] ?? 0);
    if (delta > 0) {
      const rLabel = getFormalRuneByIdV41(rid as any)?.label ?? rid;
      SoundFx.runeDrop();
      StageBridge.spawnLootBeam({
        tier: 'rune', label: rLabel, subTag: '赫拉迪姆符文', itemUid: null, isT0: Number(rid.slice(1)) >= 19,
      });
      pushLog(`◈ 符文掉落：拾获【${rLabel}】×${delta} · 金币 +${goldGain}`, 'q-rune font-bold');
    }
  }
  for (const [gid, cnt] of Object.entries(after.wallet.gems)) {
    const delta = cnt - (before.wallet.gems[gid] ?? 0);
    if (delta > 0) {
      pushLog(`❖ 宝石掉落：拾获【${getFormalGemByIdV41(gid as any)?.label ?? gid}】×${delta}`, 'text-sky-300');
    }
  }
  const prevRelicUids = new Set((before.wallet.relics ?? []).map((r) => r.relicUid));
  for (const relic of after.wallet.relics ?? []) {
    if (prevRelicUids.has(relic.relicUid)) continue;
    SoundFx.uniqueDrop();
    StageBridge.spawnLootBeam({
      tier: relic.isSunderRelic ? 'keystone' : 'unique',
      label: relic.label,
      subTag: relic.isSunderRelic ? '破免契石' : '赫拉迪姆圣物',
      itemUid: relic.relicUid,
      isT0: Boolean(relic.isSunderRelic),
    });
    pushLog(
      `✦ 圣物掉落：拾获【${relic.label}】(${relic.isSunderRelic ? '破免契石' : '赫拉迪姆圣物'})`,
      relic.isSunderRelic ? 'q-unique font-bold' : 'text-amber-300 font-semibold',
    );
  }
  const prevJewelUids = new Set(before.wallet.jewels.map((j) => j.jewelUid));
  for (const jewel of after.wallet.jewels) {
    if (prevJewelUids.has(jewel.jewelUid)) continue;
    const isUnique = jewel.rarity === 'unique';
    if (isUnique) SoundFx.uniqueDrop();
    StageBridge.spawnLootBeam({
      tier: isUnique ? 'unique' : 'rare',
      label: jewel.label,
      subTag: isUnique ? '暗金刻面宝珠' : '稀有亮金宝珠',
      itemUid: jewel.jewelUid,
      isT0: isUnique,
    });
    pushLog(
      `◈ 宝珠掉落：拾获【${jewel.label}】(${isUnique ? '暗金刻面宝珠' : '稀有亮金宝珠'})`,
      isUnique ? 'q-unique font-bold' : 'q-rare',
    );
  }
}

export function settleWaveLootIntoV41SessionV4(params: {
  readonly areaLevel: number;
  readonly isBoss: boolean;
  readonly playersCount: number;
  readonly rollByte: number;
  readonly lootContextV42?: WaveLootContextV42;
  readonly guaranteedFixedEmbers?: number;
  readonly afterCommitted?: (after: ReturnType<V41LiveSession['getSession']>) => void;
}): boolean {
  const v41 = _registeredV41Session;
  if (!v41) return false;
  void enqueueSettlement(() => commitWave(v41, params), 'wave_loot');
  return true;
}

async function commitWave(v41: V41LiveSession, params: Parameters<typeof settleWaveLootIntoV41SessionV4>[0]): Promise<void> {
  const before = v41.getSession();
  if (isEquipmentStorageFullV41(before)) return;
  const intent = buildSingleWaveLootIntentV42({
    areaLevel: params.areaLevel,
    isBoss: params.isBoss,
    playersCount: params.playersCount,
    rollByte: params.rollByte,
    lootContextV42: params.lootContextV42,
    guaranteedFixedEmbers: params.guaranteedFixedEmbers,
    expectedRev: before.rev,
    claimId: before.claimWatermark + 1,
    lootFilter: readActiveLootFilterV41(),
  });
  const res = await v41.commitIntent(intent);
  if (!res.ok) throw new Error(res.errorCode ?? res.status);
  if (v41 !== _registeredV41Session) return;
  const after = v41.getSession();
  projectV41LoadoutToHostGameV4(v41);
  const actualGoldGain = Math.max(0, after.wallet.gold - before.wallet.gold);
  announceCommittedWaveDropsV42(v41, before, after, actualGoldGain || intent.goldGain);
  params.afterCommitted?.(after);
  getUiHooks().renderHud?.();
  getUiHooks().renderBattleDynamic?.();
}
