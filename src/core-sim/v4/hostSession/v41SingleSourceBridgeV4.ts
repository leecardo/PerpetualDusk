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
  type ClassIdV4,
  type DifficultyTierV4,
  type EquipmentInstanceV41,
  type HeroEquipSlotV41,
  type ItemBaseCategoryV41,
  type ItemRarityV41,
  type MercEquipSlotV41,
} from '../contracts/index.js';
import { ALL_36_RUNEWORDS_V41 } from '../itemization/runewordsV41.js';
import {
  BAG_CAPACITY_V41,
  FORMAL_CATALOG_V41,
  getEndgameCatalogEntryByIdV41,
  getFormalGemByIdV41,
  getFormalRuneByIdV41,
  getThreePieceSetByIdV41,
  projectMercenaryStatsV41,
  type ItemCatalogLookupV41,
  type V41LiveSession,
} from '../itemization/index.js';
import { EMPTY_EQUIPPED_TEMPLATE_V4 } from './shellChronicleStateSyncV4.js';

let _registeredV41Session: V41LiveSession | null = null;

export { BAG_CAPACITY_V41 };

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
  mercWeapon: 'merc_weapon', mercHelm: 'merc_helm', mercArmor: 'merc_armor',
});

const HOST_PRI_TO_CLASS_AND_PREFIX: Readonly<Record<string, { readonly classId: ClassIdV4; readonly num: string }>> = {
  storm_sorcery: { classId: 'c1_elementalist', num: '1' },
  necrotic_artifice: { classId: 'c2_necromancer', num: '2' },
  horadric_arcanist: { classId: 'c3_astromancer', num: '3' },
  zealot_penitent: { classId: 'c4_bloodsworn', num: '4' },
  holy_crusader: { classId: 'c5_paladin', num: '5' },
  shadow_assassin: { classId: 'c6_assassin', num: '6' },
  valkyrie_ranger: { classId: 'c7_ranger', num: '7' },
  primal_druid: { classId: 'c8_druid', num: '8' },
};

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
  if (session) projectV41LoadoutToHostGameV4(session);
}

export function getRegisteredV41SessionForHostV4(): V41LiveSession | null {
  return _registeredV41Session;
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

export function projectV41LoadoutToHostGameV4(v41Opt?: V41LiveSession | null): void {
  const v41 = v41Opt ?? _registeredV41Session;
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
  Game.bag = sess.inventory.map((it) => makePaperDollItemProxy(it, 'bag', catalog)) as any;
  Game.stash = (sess.stash ?? []).map((it) => makePaperDollItemProxy(it, 'stash', catalog)) as any;
  Game.sunderEnabled = snap.sunderElements.length > 0;
  Game.drawer.materials.gold = sess.wallet.gold;
  Game.drawer.materials.arcane_dust = sess.wallet.arcaneDust;
  Game.drawer.materials.blacksmith_shard = sess.wallet.forgeShards;
  Game.drawer.materials.eternal_ember = sess.wallet.worldstoneEmbers;
}

export function overlayV41StatsOntoHeroAggregatedV4(st: Record<string, unknown>): void {
  const v41 = _registeredV41Session;
  if (!v41) return;
  const sess = v41.getSession();
  const snap = v41.getCompiledLoadout();
  const diffPen = sess.difficulty === 'torment' ? -120 : sess.difficulty === 'hell' ? -100 : sess.difficulty === 'nightmare' ? -40 : 0;

  st.maxHp = Math.max(60, Math.round(snap.maxLife));
  st.maxMana = Math.max(30, Math.round(snap.maxMana));
  st.max_life = st.maxHp;
  st.max_mana = st.maxMana;
  st.totalDefense = Math.max(0, Math.round(snap.liveArmor));
  st.flat_defense = st.totalDefense;
  st.fire_resist = Math.round(snap.effectiveResistances[1] + diffPen);
  st.cold_resist = Math.round(snap.effectiveResistances[2] + diffPen);
  st.lightning_resist = Math.round(snap.effectiveResistances[3] + diffPen);
  st.poison_resist = Math.round(snap.effectiveResistances[4] + diffPen);
  st.faster_cast_rate = Math.round(snap.globalFcrPct);
  st.increased_attack_speed = Math.round(snap.globalIasPct + (snap.mainHandCarrier?.localIasPct ?? 0));
  st.damage_reduced_pct = Math.round(snap.physDrPct * 100);
  st.est_evade_pct = Math.max(5, Math.min(75, Math.round(snap.dodgeChance * 100)));
  st.magic_find = Math.round(50 + snap.magicFindPct);
  st.all_skills = snap.softSkills.allSkills;
  st.effective_skill_bonus = snap.softSkills.allSkills;
  st.enemy_light_res_pierce = Math.round(Math.max(snap.sourcePenetration[1], snap.sourcePenetration[2], snap.sourcePenetration[3], snap.sourcePenetration[4]));
  st.enhanced_damage_pct = Math.round(Math.max(...snap.globalIncByElement) * 100 + (snap.mainHandCarrier?.localEd ?? 0) * 100);
  st.v41WeaponPhys = Math.round(snap.mainHandCarrier?.effectivePhys ?? (8 + sess.build.level * 3));
  st.v41DisabledSlotCount = snap.heroWear.disabledSlots.length;

  const setTags: string[] = [];
  for (const [sid, cnt] of Object.entries(snap.activeSetCounts)) {
    if (cnt >= 2) {
      const def = getThreePieceSetByIdV41(sid);
      setTags.push(`${def?.setLabel ?? sid}(${cnt}/3)`);
      if (cnt >= 3) st.hasFullSetAura = true;
    }
  }
  st.activeSetSummary = setTags.join(' + ');
}

export function overlayV41StatsOntoMercAggregatedV4(st: Record<string, unknown>): void {
  const v41 = _registeredV41Session;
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
  st.damage_reduced_pct = Math.round(mercProj.physDrPct * 100);
  st.dmg = [Math.round(mercProj.weaponEffectivePhys * 0.85), Math.round(mercProj.weaponEffectivePhys * 1.18)];
  st.v41EstimatedDps = mercProj.estimatedDps;
  st.v41AttackFrames = mercProj.attackFrames;
  st.v41AllyAuraCount = mercProj.allyAuraCount;
}

// Capture the owning session now, but allocate revisions and claim IDs only at execution.
let pendingSettlement = Promise.resolve();
function enqueueSettlement(work: () => Promise<void>): Promise<void> {
  pendingSettlement = pendingSettlement.then(work).catch((err) => {
    pushLog(`结算未完成：${err instanceof Error ? err.message : '存档写入失败'}`, 'text-red-300');
  });
  return pendingSettlement;
}
export async function syncV41HeroProgressionFromHostSlotV4(sl: any): Promise<void> {
  const v41 = _registeredV41Session;
  if (!v41 || !sl) return;
  return enqueueSettlement(() => syncProgression(v41, sl));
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

  const hostLevel = Math.max(1, Math.min(99, Math.floor(Number(sl.level || 1))));
  const hostAttrs = sl.build?.attrs ?? {};
  const nextAlloc = {
    str: Math.max(0, Math.floor(Number(hostAttrs.str || 0))),
    dex: Math.max(0, Math.floor(Number(hostAttrs.dex || 0))),
    vit: Math.max(0, Math.floor(Number(hostAttrs.vit || 0))),
    ene: Math.max(0, Math.floor(Number(hostAttrs.ene || 0))),
  };
  const mapInfo = HOST_PRI_TO_CLASS_AND_PREFIX[sl.primaryMastery];
  const rawDoc = String(sl.charBuild?.doctrine || sl.build?.doctrine || sl.charBuildV2?.priDoctrine || sl.charBuildV2?.doctrine || 'A').toUpperCase();
  const supportsC = mapInfo?.num === '4' || mapInfo?.num === '8';
  const docChar = rawDoc === 'C' && supportsC ? 'C' : rawDoc === 'B' ? 'B' : 'A';
  const nextMasteryId = mapInfo ? `${mapInfo.num}${docChar}` : sess.build.primaryMasteryId;
  const nextClassId = mapInfo ? mapInfo.classId : sess.build.primaryClassId;

  const priSk = sl.build?.priSkills ?? {};
  const nextPriPts = {
    P: Math.min(20, Math.max(0, Math.floor(Number(priSk.light_bolt ?? sess.build.primaryPoints.P)))),
    Q: Math.min(20, Math.max(0, Math.floor(Number(priSk.chain_light ?? sess.build.primaryPoints.Q)))),
    T: Math.min(12, Math.max(0, Math.floor(Number(priSk.curse_lr ?? sess.build.primaryPoints.T)))),
    U: Math.min(12, Math.max(0, Math.floor(Number(priSk.static_field ?? sess.build.primaryPoints.U)))),
  };

  const curAlloc = sess.build.allocatedAttributes;
  const curPts = sess.build.primaryPoints;
  if (
    hostLevel !== sess.build.level ||
    nextMasteryId !== sess.build.primaryMasteryId ||
    nextAlloc.str !== curAlloc.str || nextAlloc.dex !== curAlloc.dex ||
    nextAlloc.vit !== curAlloc.vit || nextAlloc.ene !== curAlloc.ene ||
    nextPriPts.P !== curPts.P || nextPriPts.Q !== curPts.Q ||
    nextPriPts.T !== curPts.T || nextPriPts.U !== curPts.U
  ) {
    await commit({
      kind: 'town_update_build',
      expectedRev: sess.rev,
      nextBuild: {
        ...sess.build,
        level: hostLevel,
        primaryClassId: nextClassId,
        primaryMasteryId: nextMasteryId,
        primaryPoints: nextPriPts,
        allocatedAttributes: nextAlloc,
      },
      confirmDisableRisk: true,
    });
  }
  if (v41 === _registeredV41Session) projectV41LoadoutToHostGameV4(v41);
}

export function depositAllUnlockedToV41StashFromHostV4(): void {
  const v41 = _registeredV41Session;
  if (!v41) return;
  void (async () => {
    const beforeCnt = v41.getSession().inventory.length;
    const res = await v41.commitIntent({ kind: 'deposit_stash_v41', expectedRev: v41.getSession().rev, allUnlocked: true });
    if (res.ok && (Game as any)?.autoSortOnDeposit !== false) {
      await v41.commitIntent({ kind: 'sort_container_v41', expectedRev: v41.getSession().rev, container: 'stash' });
    }
    const moved = Math.max(0, beforeCnt - v41.getSession().inventory.length);
    projectV41LoadoutToHostGameV4(v41);
    if (res.ok && moved > 0) pushLog(`🏛 已将随身 ${moved} 件未锁定战利品转入共享仓库。`, 'text-emerald-300');
    renderAll();
  })();
}

function readActiveLootFilterV41() {
  const f = (Game as any)?.filter;
  return {
    salvageWhite: f?.ignoreWhite !== false && f?.salvageWhite !== false,
    autoStashValuableBases: f?.autoStashValuableBases !== false,
    autoSortStash: (Game as any)?.autoSortOnDeposit !== false,
    salvageMagic: Boolean(f?.salvageMagic),
    salvageRare: Boolean(f?.salvageLowRare || f?.salvageRare),
  };
}

export function resolveEffectiveZoneAndDropLevelsV4(chronicle: any, sl: any, curr: any): { readonly zoneLvl: number; readonly dropLvl: number } {
  const heroLvl = Math.max(1, Math.floor(Number(sl?.level || 1)));
  const rawZone = Math.max(1, Math.floor(Number(curr?.lvl || heroLvl)));
  const tzUnlocked = Boolean(chronicle?.isTerrorZoneUnlockedForSlot?.(sl));
  const inTz = tzUnlocked && (curr?.depth || 0) > 0 && ((curr?.act || 1) === chronicle?.activeTerrorAct || curr?.type === 'tz');
  const diffId = String(sl?.difficulty || 'normal');
  const tzCap = diffId === 'hell' ? Number(chronicle?.getActiveHellTormentSpec?.()?.tzCap || 96) : diffId === 'nightmare' ? 74 : 45;
  const zoneLvl = inTz ? Math.min(tzCap, Math.max(rawZone, heroLvl + 2)) : rawZone;
  // In Normal & Nightmare non-TZ onboarding, pace drop level within heroLvl + 2 when auto-cruise outpaces XP
  const dropLvl = !inTz && (diffId === 'normal' || diffId === 'nightmare') && zoneLvl > heroLvl + 2
    ? Math.max(1, heroLvl + 2)
    : zoneLvl;
  return { zoneLvl, dropLvl };
}

export function settleOfflineSecondsIntoV41V4(elapsedSeconds: number, chronicle?: any): void {
  const v41 = _registeredV41Session;
  if (!v41 || !Number.isFinite(elapsedSeconds) || elapsedSeconds < 5) return;
  const sl = chronicle?.getActiveSlot?.() ?? v41.getSession().build;
  const { dropLvl: alvl } = resolveEffectiveZoneAndDropLevelsV4(chronicle, sl, chronicle?.getCurrentDagNode?.());
  const waveBundles = Math.max(1, Math.min(12, Math.round(elapsedSeconds / 1200)));
  void enqueueSettlement(async () => {
    for (let w = 0; w < waveBundles; w++) {
      const cur = v41.getSession();
      const result = await v41.commitIntent({
        kind: 'settle_wave_loot_v41',
        expectedRev: cur.rev,
        claimId: cur.claimWatermark + 1,
        areaLevel: alvl,
        goldGain: Math.round((140 + alvl * 22) * Math.max(0.5, elapsedSeconds / (waveBundles * 1200))),
        dustGain: 4,
        shardGain: 2,
        emberGain: w === waveBundles - 1 && alvl >= 45 ? 1 : 0,
        rollEquipmentDrop: w % 2 === 0,
        rollMaterialDrop: w % 4 === 0,
        isBossEncounter: w === waveBundles - 1,
        lootFilter: readActiveLootFilterV41(),
      });
      if (!result.ok) throw new Error(result.errorCode ?? result.status);
    }
    if (v41 !== _registeredV41Session) return;
    projectV41LoadoutToHostGameV4(v41);
    renderAll();
  });
}

export function settleOfflineTwoHoursIntoV41V4(chronicle?: any): void {
  settleOfflineSecondsIntoV41V4(7200, chronicle);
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
      subTag: dropped.isNaturalT0 ? '★T0 天选神恩圣物降临' : '🏆 144 赫拉迪姆圣杯新藏品首次点亮',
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

export function settleWaveLootIntoV41SessionV4(params: {
  readonly areaLevel: number;
  readonly isBoss: boolean;
  readonly playersCount: number;
  readonly rollByte: number;
}): boolean {
  const v41 = _registeredV41Session;
  if (!v41) return false;
  void enqueueSettlement(() => commitWave(v41, params));
  return true;
}

async function commitWave(v41: V41LiveSession, params: Parameters<typeof settleWaveLootIntoV41SessionV4>[0]): Promise<void> {
  const before = v41.getSession();
  const mlvl = Math.max(1, Math.floor(params.areaLevel));
  const ppMult = 1 + (Math.max(1, params.playersCount) - 1) * 0.25;
  const goldGain = Math.round((20 + mlvl * 12 + (params.rollByte % 25)) * ppMult);
  const dustGain = params.isBoss ? 4 : params.rollByte % 3 === 0 ? 1 : 0;
  const shardGain = params.isBoss ? 2 : params.rollByte % 5 === 0 ? 1 : 0;
  const emberGain = params.isBoss && mlvl >= 45 ? 1 : 0;
  const rollEquip = params.isBoss ? (params.rollByte % 100) < 42 : (params.rollByte % 100) < 20;
  const rollMat = params.isBoss ? (params.rollByte % 100) < 55 : (params.rollByte % 100) >= 92;
  const prevInvUids = new Set(before.inventory.map((x) => x.itemUid));
  const prevStashUids = new Set((before.stash ?? []).map((x) => x.itemUid));
  const prevGrailCnt = before.grail.discoveredCatalogIds.length;
  const prevRunes = before.wallet.runes;
  const prevGems = before.wallet.gems;

  await v41
    .commitIntent({
      kind: 'settle_wave_loot_v41',
      expectedRev: before.rev,
      claimId: before.claimWatermark + 1,
      areaLevel: mlvl,
      goldGain,
      dustGain,
      shardGain,
      emberGain,
      rollEquipmentDrop: rollEquip,
      rollMaterialDrop: rollMat,
      isBossEncounter: params.isBoss,
      lootFilter: readActiveLootFilterV41(),
    })
    .then((res) => {
      if (!res.ok) throw new Error(res.errorCode ?? res.status);
      if (v41 !== _registeredV41Session) return;
      const after = v41.getSession();
      projectV41LoadoutToHostGameV4(v41);
      const newGrailLit = after.grail.discoveredCatalogIds.length > prevGrailCnt;
      const newInvItem = after.inventory.find((x) => !prevInvUids.has(x.itemUid));
      const newStashItem = (after.stash ?? []).find((x) => !prevStashUids.has(x.itemUid));
      if (newInvItem) {
        announceNewlySettledEquipment(v41, newInvItem, false, newGrailLit, goldGain);
      } else if (newStashItem) {
        announceNewlySettledEquipment(v41, newStashItem, true, newGrailLit, goldGain);
      }
      for (const [rid, cnt] of Object.entries(after.wallet.runes)) {
        if (cnt > (prevRunes[rid] ?? 0)) {
          const rLabel = getFormalRuneByIdV41(rid as any)?.label ?? rid;
          SoundFx.runeDrop();
          StageBridge.spawnLootBeam({
            tier: 'rune', label: rLabel, subTag: '赫拉迪姆符文', itemUid: null, isT0: Number(rid.slice(1)) >= 19,
          });
          pushLog(`◈ 符文掉落：拾获【${rLabel}】×1 · 金币 +${goldGain}`, 'q-rune font-bold');
        }
      }
      for (const [gid, cnt] of Object.entries(after.wallet.gems)) {
        if (cnt > (prevGems[gid] ?? 0)) {
          pushLog(`❖ 宝石掉落：拾获【${getFormalGemByIdV41(gid as any)?.label ?? gid}】×1`, 'text-sky-300');
        }
      }
      getUiHooks().renderHud?.();
      getUiHooks().renderBattleDynamic?.();
    });
}
