/**
 * PerpetualDusk V4 · Pure Zero-DOM DAG Generator, Realm Factories & Hero Slot Builder
 * Deterministic seed generator & logical clock (zero Math.random / Date.now / DOM).
 */

import { DIFFICULTY_TIERS, MASTERY_DEFS } from '../../data/index.js';
import {
  getWaypointBaseLevelV42,
  getWaypointByIdV42,
  normalizeWaypointDifficultyV42,
  WAYPOINT_HUNT_ZONES_V42,
} from './waypointAndRealmCatalogV42.js';
import {
  buildDefaultGambitsForMastery,
  ensureSlotDifficultyFields,
  ensureSlotWaypointFields,
} from '../../formulas/statsAndPierce.js';
import {
  createRareItem,
  createSocketedBase,
  finalizeItemDefenseAndDamage,
  mintRandomRunewordItem,
} from '../../items/itemFactory.js';
import { getPrimaryDoctrineV2, syncSlotCharBuildV2 } from './shellMasteryProjectionV4.js';
import { allocateUniqueHostSlotIdV43 } from './slotIdentityRepairV43.js';

let _detRngState = 0x20261215;
let _logicalClockMs = 1765800000000;

export function nextDetUint32V4(): number {
  let x = _detRngState >>> 0;
  if (x === 0) x = 0x6d2b79f5;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  _detRngState = x >>> 0;
  return _detRngState;
}

export function nextDetFloatV4(): number {
  return nextDetUint32V4() / 4294967296;
}

export function nextLogicalClockMsV4(explicitMs?: number): number {
  if (typeof explicitMs === 'number' && Number.isFinite(explicitMs) && explicitMs > _logicalClockMs) {
    _logicalClockMs = Math.floor(explicitMs);
    return _logicalClockMs;
  }
  _logicalClockMs += 1000;
  return _logicalClockMs;
}

export function holdSlotAtCampV4(sl: { battleTrackMode?: string; currentNodeId?: string; _manualCampHold?: boolean; navEpochV48?: number }): void {
  sl.battleTrackMode = 'expedition';
  sl.currentNodeId = 'd0_camp';
  sl._manualCampHold = true;
  sl.navEpochV48 = Math.max(0, Math.floor(Number(sl.navEpochV48 || 0))) + 1;
}

export const HELL_TORMENT_OATHS_V4 = [
  {
    tier: 0, id: 'wt0', short: '标准地狱', badge: '🔥 誓约:标准',
    pillCls: 'bg-stone-900 hover:bg-stone-800 border-stone-600/70 text-stone-200',
    hpMult: 1.0, dmgMult: 1.0, resStrip: 0, leechMult: 0.45, affixCount: 3, speedBonus: 1.0,
    regenPctPerSec: 0, miBonusMult: 1.0, wsBonusMult: 1.0, xpBonusMult: 1.0, tzCap: 96, doubleElite: false,
    desc: '标准地狱终局基准：3词缀精锐 · -100%全抗惩罚 · 吸血效能45% · 恐怖地带上限Lv.96',
  },
  {
    tier: 1, id: 'wt1', short: '苦痛I', badge: '🔥 誓约:苦痛I',
    pillCls: 'bg-orange-950/85 hover:bg-orange-900 border-orange-500/75 text-orange-200',
    hpMult: 1.45, dmgMult: 1.15, resStrip: 15, leechMult: 0.38, affixCount: 3, speedBonus: 1.08,
    regenPctPerSec: 1.2, miBonusMult: 1.25, wsBonusMult: 1.25, xpBonusMult: 1.2, tzCap: 97, doubleElite: false,
    desc: '额外-15%抗性剥离 · 怪物攻速+8%与1.2%/s自愈 · 特绿MI率×1.25 · 经验×1.20 · TZ上限Lv.97',
  },
  {
    tier: 2, id: 'wt2', short: '苦痛II', badge: '🔥 誓约:苦痛II',
    pillCls: 'bg-red-950/85 hover:bg-red-900 border-red-500/75 text-red-200',
    hpMult: 2.05, dmgMult: 1.3, resStrip: 30, leechMult: 0.32, affixCount: 4, speedBonus: 1.14,
    regenPctPerSec: 2.0, miBonusMult: 1.5, wsBonusMult: 1.5, xpBonusMult: 1.4, tzCap: 98, doubleElite: false,
    desc: '四词缀高危精锐 · 额外-30%抗性剥离 · 吸血32% · 2.0%/s自愈 · 特绿MI率×1.50 · 经验×1.40 · TZ上限Lv.98',
  },
  {
    tier: 3, id: 'wt3', short: '绝望III', badge: '☠ 誓约:绝望III',
    pillCls: 'bg-fuchsia-950/90 hover:bg-fuchsia-900 border-fuchsia-400/80 text-fuchsia-200',
    hpMult: 2.85, dmgMult: 1.48, resStrip: 45, leechMult: 0.26, affixCount: 4, speedBonus: 1.2,
    regenPctPerSec: 2.8, miBonusMult: 1.85, wsBonusMult: 2.0, xpBonusMult: 1.65, tzCap: 99, doubleElite: true,
    desc: '四词缀双精英护卫 · 额外-45%抗性剥离 · 吸血26% · 2.8%/s自愈 · 特绿MI率×1.85 · 经验×1.65 · TZ上限Lv.99',
  },
] as const;

const LORE_NAME_POOL: Record<string, readonly string[]> = {
  valkyrie_ranger: ['弗拉维', '卡夏之影', '林风斥候', '银羽追猎者'],
  storm_sorcery: ['伊森德拉', '天火司祭', '霜雷旅人', '苍穹织法者'],
  necrotic_artifice: ['莫尔德', '祖尔', '白骨守墓人', '静默司骸'],
  horadric_arcanist: ['奥尔德林', '塔拉夏学徒', '星轨观测者', '秘典守夜人'],
  primal_druid: ['阿尔德', '荒野行者', '橡木先知', '灰熊誓约者'],
  holy_crusader: ['乔汉娜', '圣光守卫', '晨曦骑士', '撒卡兰姆盾卫'],
  zealot_penitent: ['科力克', '亚瑞特苦修', '血誓战狂', '裂岩剑卫'],
  shadow_assassin: ['娜塔亚', '夜帷影刃', '无声猎手', '残月武僧'],
};

export function rollDeterministicLoreNameV4(pri?: string): string {
  const pool = LORE_NAME_POOL[pri || ''] ?? ['余烬守望者', '断壁旅人', '永暮先驱'];
  return pool[nextDetUint32V4() % pool.length];
}

export function generate15LayerDagV4(seed: number, diffId = 'normal'): any[] {
  const diff = (DIFFICULTY_TIERS as any)[diffId] || DIFFICULTY_TIERS.normal;
  let s = (seed >>> 0) || 20261209;
  const nextRand = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
  const actData = [
    { act: 1, zones: ['冰冷之原', '遗忘高塔第五层', '地下墓穴暗厅'], boss: '痛苦女王·安达利尔' },
    { act: 2, zones: ['古代通道', '神秘避难所星轨', '塔·拉夏古墓'], boss: '痛苦之王·督瑞尔' },
    { act: 3, zones: ['库拉斯特下层', '崔凡克议会厅', '憎恨囚牢二层'], boss: '憎恨之王·墨菲斯托' },
    { act: 4, zones: ['绝望平原', '火焰之河熔炉', '混沌圣殿'], boss: '深渊之主·恐惧魔君' },
    { act: 5, zones: ['水晶通道冰窟', '尼拉塞克神殿', '世界之石要塞'], boss: '毁灭之王·巴尔' },
  ];
  const affixes = diffId === 'normal'
    ? ['特别快速', '火焰强化', '冰冷强化', '法力燃烧', '皮肤硬化', '额外强壮']
    : ['狂热灵气', '闪电强化', '特别快速', '诅咒(伤害加深)', '多重射击', '信念审判'];
  const layers: any[][] = [[{
    nodeId: 'd0_camp', depth: 0, lane: 0, act: 1, type: 'camp', stageKey: '1',
    name: `罗格先祖营地 · ${diff.name} (D0)`, lvl: Math.max(1, diff.lvlBase),
    mod: `${diff.fullLabel}安全整备区（抗性惩罚 ${diff.resPenalty === 0 ? '0%' : `-${diff.resPenalty}%`}）`,
    nextNodeIds: [] as string[], cleared: true,
  }]];
  for (let d = 1; d <= 15; d++) {
    const info = actData[Math.min(4, Math.ceil(d / 3) - 1)];
    const actWps = WAYPOINT_HUNT_ZONES_V42.filter((w) => w.act === info.act);
    const isBoss = d % 3 === 0;
    const hasWp = d % 3 === 2;
    const cnt = isBoss ? 1 : 2;
    const row: any[] = [];
    for (let l = 0; l < cnt; l++) {
      const r = nextRand();
      const type = isBoss ? 'boss' : (hasWp && l === 0 ? 'waypoint' : (r < 0.35 ? 'rune' : r < 0.65 ? 'relic' : 'elite'));
      const i1 = Math.floor(nextRand() * affixes.length);
      const a1 = affixes[i1];
      const a2 = affixes[(i1 + 1 + Math.floor(nextRand() * (affixes.length - 1))) % affixes.length];
      const lvl = Math.min(96, Math.round(diff.lvlBase + d * diff.lvlStep));
      const stageKey = isBoss
        ? (actWps[actWps.length - 1]?.stageKey || String(info.act))
        : (actWps[((d - 1) + l) % Math.max(1, actWps.length - 1)]?.stageKey || String(info.act));
      const name = type === 'boss' ? `D${d} 魔神殿 · ${info.boss}`
        : type === 'waypoint' ? `D${d} 古路点 · ${info.zones[0]}`
        : type === 'relic' ? `D${d} 赫拉迪姆神殿 · ${info.zones[l % 3]}`
        : type === 'rune' ? `D${d} 符文深渊 · ${info.zones[l % 3]}`
        : `D${d} 精英裂隙 · ${info.zones[l % 3]}`;
      const mod = type === 'boss' ? `第${info.act}幕守关魔神 · 击败解锁完美撤离与章节路点`
        : type === 'waypoint' ? '庇护所路点锚点 · 可在此零损耗将随身战利品全部入库'
        : `词缀：${a1}+${a2}`;
      row.push({ nodeId: `d${d}_L${l}`, depth: d, lane: l, act: info.act, type, stageKey, name, lvl, mod, nextNodeIds: [], cleared: false });
    }
    layers.push(row);
  }
  for (let d = 0; d < 15; d++) {
    for (const curr of layers[d]) {
      curr.nextNodeIds = layers[d + 1].map((n) => n.nodeId);
    }
  }
  return layers.flat();
}

export function buildPureZeroLegacyRealmV4(realm: string, seasonId = 'pioneer_s1'): any {
  return {
    realmKey: `${realm}:${seasonId}`,
    realm,
    runes: {},
    jewels: {},
    customJewels: [],
    materials: { gold: 0, arcane_dust: 0, blacksmith_shard: 0, worldstone_shard: 0, eternal_ember: 0 },
    grailUniques: [],
    grailSets: [],
    grailRunewords: [],
    grailRunes: [],
    reserveCharms: [],
    atlasPoints: 0,
    atlasRanks: { at_tz_surge: 0, at_rune_echo: 0, at_worldstone: 0, at_pack_size: 0 },
    pandemonium: {
      keys: { terror: 0, hate: 0, destruction: 0 },
      organs: { horn: 0, eye: 0, brain: 0 },
      essences: { twisted: 0, charged: 0, burning: 0, festering: 0 },
      absolutionTokens: 0,
      cowsCleared: 0,
      openedMiniPortals: [],
      worldEventPct: 0,
      ubersSlain: 0,
      dcloneSlain: 0,
      despairSigils: 0,
      pinnacleSlain: 0,
    },
  };
}

export function buildFreshSandboxRealmV4(realm: string): any {
  return {
    realmKey: `${realm}:standard`,
    realm,
    runes: {
      rune_06_ith: 2, rune_07_tal: 4, rune_08_ral: 3, rune_09_ort: 4,
      rune_10_thul: 3, rune_11_amn: 3, rune_12_sol: 2, rune_15_hel: 3,
      rune_23_mal: 1, rune_24_ist: 1, rune_30_ber: 1, rune_31_jah: 1, rune_32_cham: 1, rune_33_zod: 1,
    },
    jewels: { jwl_rainbow_facet: 2, jwl_ruby_fervor: 2, jwl_scintillating: 2, jwl_primal_pack: 1 },
    customJewels: [],
    materials: { gold: 185000, arcane_dust: 48, blacksmith_shard: 18, worldstone_shard: 4, eternal_ember: 2 },
    grailUniques: ['uniq_oculus', 'uniq_vipermagi'],
    grailSets: [],
    grailRunewords: ['rw_infinity'],
    grailRunes: ['rune_07_tal', 'rune_09_ort', 'rune_10_thul', 'rune_11_amn', 'rune_15_hel', 'rune_30_ber'],
    reserveCharms: [],
    atlasPoints: 3,
    atlasRanks: { at_tz_surge: 1, at_rune_echo: 0, at_worldstone: 1, at_pack_size: 0 },
  };
}

export function buildStandbyPreviewSlotV4(pri: string, sec: string, standbyDag: any[]): any {
  const effSec = sec === pri ? (pri === 'storm_sorcery' ? 'horadric_arcanist' : 'storm_sorcery') : sec;
  const previewSl = {
    slotId: '__standby_preview__',
    isStandbyPreview: true,
    heroName: '待缔约先驱',
    level: 1,
    xp: 0,
    startMode: 'pure_zero_legacy_lv1',
    realm: 'softcore',
    seasonId: 'pioneer_s1',
    charBuild: {
      str: 0, dex: 0, vit: 0, ene: 0,
      doctrine: 'A', secDoctrine: 'A',
      priSkills: [0, 0, 0, 0, 0, 0], secSkills: [0, 0, 0, 0], respecTokens: 1,
    },
    primaryMastery: pri,
    secondaryMastery: effSec,
    isFallenHardcore: false,
    epitaph: '',
    difficulty: 'normal',
    unlockedDifficulties: ['normal'],
    clearedDifficulties: [],
    honorTitle: '',
    activeWeaponSet: 1,
    sunderEnabled: false,
    ironGolem: null,
    tpScrolls: 3,
    activeShrines: [],
    questRewards: { completed: [], akaraAllStats: 0, bonusSkillPts: 0, bonusBaseLife: 0, anyaAllRes: 0, larzukVouchers: 0 },
    dagNodes: standbyDag,
    currentNodeId: 'd0_camp',
  };
  syncSlotCharBuildV2(previewSl);
  return previewSl;
}

export function createRouteStarterWeaponV4(pri: string, docCode = 'A'): { weapon: any; companionOffhand: any | null } {
  const doc = docCode === 'C' ? 'C' : docCode === 'B' ? 'B' : 'A';
  let spec: { baseId: string; soc: number; name: string; dmgOverride?: [number, number] };
  let companionOffhand: any | null = null;
  if (pri === 'valkyrie_ranger' && doc === 'B') {
    spec = { baseId: 'titan_matriarch_jav', soc: 0, name: '见习游侠的粗铁猎标', dmgOverride: [6, 15] };
  } else if (pri === 'valkyrie_ranger') {
    spec = { baseId: 'hunter_bow', soc: 2, name: '见习游侠的粗制猎弓' };
    const quiver = createSocketedBase('hunting_quiver', 0, 'normal', false);
    quiver.ilvl = 1;
    quiver.alvl = 1;
    quiver.reqLvlOverride = 1;
    quiver.reqStrOverride = 0;
    quiver.reqDexOverride = 0;
    quiver.displayName = '见习游侠的粗皮箭袋';
    quiver.modifiers = [{ stat: 'pierce_arrow_pct', value: 8, source: 'implicit' }];
    finalizeItemDefenseAndDamage(quiver);
    companionOffhand = quiver;
  } else if (pri === 'shadow_assassin') {
    spec = { baseId: 'wrist_blade', soc: 2, name: doc === 'B' ? '夜帷学徒的武学腕刃' : '夜帷学徒的粗铁腕刃' };
  } else if (pri === 'zealot_penitent') {
    spec = doc === 'C'
      ? { baseId: 'colossus_blade', soc: 2, name: '修道院学徒的粗铁巨剑', dmgOverride: [10, 22] }
      : { baseId: 'crystal_sword', soc: 2, name: '修道院学徒的粗铁长剑' };
  } else if (pri === 'holy_crusader') {
    spec = doc === 'B' ? { baseId: 'flail', soc: 2, name: '圣堂学徒的粗铁连枷' } : { baseId: 'crystal_sword', soc: 2, name: '圣堂学徒的仪式长剑' };
  } else if (pri === 'primal_druid') {
    spec = doc === 'B'
      ? { baseId: 'elder_feral_staff', soc: 2, name: '荒野学徒的铁木兽杖', dmgOverride: [8, 17] }
      : doc === 'C'
        ? { baseId: 'elder_feral_staff', soc: 2, name: '荒野学徒的唤兽图腾杖', dmgOverride: [6, 13] }
        : { baseId: 'oaken_wand', soc: 2, name: '荒野学徒的焦木图腾杖', dmgOverride: [4, 9] };
  } else if (pri === 'necrotic_artifice') {
    spec = { baseId: 'oaken_wand', soc: 2, name: '拉斯玛学徒的枯木骨杖', dmgOverride: [4, 9] };
  } else {
    spec = { baseId: 'jared_stone', soc: 2, name: '司辰学徒的微光法球' };
  }
  const wep = createSocketedBase(spec.baseId, spec.soc, 'normal', false);
  wep.ilvl = 1;
  wep.alvl = 1;
  wep.reqLvlOverride = 1;
  wep.reqStrOverride = 0;
  wep.reqDexOverride = 0;
  if (spec.dmgOverride) wep.baseDamageOverride = spec.dmgOverride;
  wep.displayName = spec.name;
  wep._routeStarterTag = `${pri}:${doc}`;
  finalizeItemDefenseAndDamage(wep);
  return { weapon: wep, companionOffhand };
}

function provisionEndgameSlotGearV4(
  slotId: string,
  rKey: string,
  pri: string,
  registerItem: (item: any, realmKey: string, ownerScope: string) => void,
): void {
  const mkUniq = (_uId: string, fb: string) => createRareItem(fb, 85, true, 4);
  const eqWep = pri === 'valkyrie_ranger'
    ? mkUniq('uniq_windforce', 'hydra_bow')
    : pri === 'shadow_assassin'
      ? mkUniq('uniq_bartuc', 'runic_talons')
      : pri === 'zealot_penitent'
        ? mintRandomRunewordItem('phase_blade', 5, 'rw_grief', { quality: 'superior', ilvl: 85, reqDexOverride: 60 })
        : mintRandomRunewordItem('crystal_sword', 4, 'rw_spirit', { ilvl: 45 });
  eqWep.reqStrOverride = 0;
  eqWep.reqDexOverride = 0;
  const eqArm = mkUniq('uniq_vipermagi', 'archon_plate');
  eqArm.reqStrOverride = 0;
  registerItem(eqWep, rKey, `char:${slotId}:equipped:weapon`);
  registerItem(eqArm, rKey, `char:${slotId}:equipped:armor`);
}

export function provisionSlotStarterGearV43(
  slotId: string,
  rKey: string,
  validPri: string,
  doc: 'A' | 'B' | 'C',
  isPioneer: boolean,
  registerItem: (item: any, realmKey: string, ownerScope: string) => void,
): void {
  if (!isPioneer) {
    provisionEndgameSlotGearV4(slotId, rKey, validPri, registerItem);
    return;
  }
  const starter = createRouteStarterWeaponV4(validPri, doc);
  const rusticArm = createSocketedBase('quilted_armor', 2, 'normal', false);
  rusticArm.ilvl = 1;
  rusticArm.alvl = 1;
  rusticArm.reqLvlOverride = 1;
  rusticArm.reqStrOverride = 0;
  rusticArm.displayName = '风化荒野行者皮甲 [2孔隐秘底材]';
  finalizeItemDefenseAndDamage(rusticArm);
  registerItem(starter.weapon, rKey, `char:${slotId}:equipped:weapon`);
  registerItem(rusticArm, rKey, `char:${slotId}:equipped:armor`);
  if (starter.companionOffhand) {
    registerItem(starter.companionOffhand, rKey, `char:${slotId}:equipped:shield`);
  }
}

export function createMaterializedHeroSlotV4(
  params: {
    readonly heroName: string;
    readonly realm: string;
    readonly pri: string;
    readonly sec: string;
    readonly startMode: string;
    readonly initialDoc: string;
    readonly seq: number;
    readonly existingSlots?: readonly any[];
    readonly restore?: { slotId: string; seed: number };
  },
  registerItem: (item: any, realmKey: string, ownerScope: string) => void,
): { readonly slot: any; readonly realmKey: string; readonly isPioneer: boolean; readonly nextSeq: number } {
  const cleanRealm = params.realm === 'hardcore' ? 'hardcore' : 'softcore';
  const validPri = (MASTERY_DEFS as any)[params.pri] ? params.pri : 'storm_sorcery';
  const validSec = (MASTERY_DEFS as any)[params.sec] && params.sec !== validPri
    ? params.sec
    : (validPri === 'storm_sorcery' ? 'horadric_arcanist' : 'storm_sorcery');
  const isPioneer = params.startMode !== 'lv88_endgame';
  const seasonId = isPioneer ? 'pioneer_s1' : 'standard';
  const rKey = `${cleanRealm}:${seasonId}`;
  const alloc = params.restore?.slotId
    ? { slotId: params.restore.slotId, nextSeq: params.seq }
    : allocateUniqueHostSlotIdV43(params.existingSlots ?? [], cleanRealm, params.seq);
  const slotId = alloc.slotId;
  const doc = params.initialDoc === 'C' || params.initialDoc === 'B' ? params.initialDoc : 'A';

  if (!params.restore || !isPioneer) {
    provisionSlotStarterGearV43(slotId, rKey, validPri, doc, isPioneer, registerItem);
  }

  const diff = isPioneer ? 'normal' : 'hell';
  const level = isPioneer ? 1 : 88;
  const mercType = validPri === 'necrotic_artifice' || validPri === 'primal_druid'
    ? 'act3_ironwolf'
    : validPri === 'valkyrie_ranger'
      ? 'act5_barbarian'
      : validPri === 'zealot_penitent' || validPri === 'shadow_assassin'
        ? 'act1_rogue'
        : 'act2_desert';
  const slot: any = {
    slotId,
    heroName: (params.heroName || '').trim() || rollDeterministicLoreNameV4(validPri),
    realm: cleanRealm,
    seasonId,
    startMode: isPioneer ? 'pure_zero_legacy_lv1' : 'lv88_endgame',
    level,
    xp: 0,
    primaryMastery: validPri,
    secondaryMastery: validSec,
    difficulty: diff,
    unlockedDifficulties: isPioneer ? ['normal'] : ['normal', 'nightmare', 'hell'],
    clearedDifficulties: isPioneer ? [] : ['normal', 'nightmare'],
    isFallenHardcore: false,
    epitaph: '',
    activeWeaponSet: 1,
    playersCount: 1,
    sunderEnabled: false,
    tpScrolls: 3,
    activeShrines: [],
    mercType,
    gambitPreset: 'balanced',
    gambits: buildDefaultGambitsForMastery(validPri, cleanRealm === 'hardcore', 'balanced'),
    charBuild: isPioneer
      ? { str: 0, dex: 0, vit: 0, ene: 0, doctrine: doc, secDoctrine: 'A', priSkills: [0, 0, 0, 0, 0, 0], secSkills: [0, 0, 0, 0], respecTokens: 1 }
      : { str: 45, dex: 45, vit: 195, ene: 35, doctrine: doc, secDoctrine: 'A', allocationVersion: 1, priSkills: doc === 'A' ? [20,20,12,8,0,0] : doc === 'B' ? [20,20,0,0,12,8] : [20,20,0,0,0,0], secSkills: [8, 6, 4, 2], respecTokens: 3 },
    questRewards: isPioneer
      ? { completed: [], akaraAllStats: 0, bonusSkillPts: 0, bonusBaseLife: 0, anyaAllRes: 0, larzukVouchers: 0 }
      : {
          completed: [
            'normal:d3', 'normal:d5', 'normal:d10', 'normal:d12', 'normal:d15',
            'nightmare:d3', 'nightmare:d5', 'nightmare:d10', 'nightmare:d12', 'nightmare:d15',
          ],
          akaraAllStats: 10, bonusSkillPts: 4, bonusBaseLife: 40, anyaAllRes: 20, larzukVouchers: 1,
        },
    dagNodes: generate15LayerDagV4(params.restore?.seed ?? (nextDetUint32V4() & 0x7fffffff), diff),
    currentNodeId: 'd0_camp',
    battleTrackMode: 'expedition',
    expeditionRunIdV491: `exp491:${alloc.slotId}:${(params.restore ? (params.restore.seed >>> 0) : nextDetUint32V4()).toString(16)}:init`,
    expeditionBossClearsInRunV491: {},
  };
  syncSlotCharBuildV2(slot);
  if (!isPioneer && doc === 'C') {
    const {aoe,single} = getPrimaryDoctrineV2(validPri, doc).slots;
    slot.charBuildV2.priRanks = {[aoe.id]:12,[single.id]:8};
  }
  return { slot, realmKey: rKey, isPioneer, nextSeq: alloc.nextSeq };
}

export function calcXpRequiredForLevelV4(lvl: number): number {
  const l = Math.max(1, Math.floor(lvl || 1));
  if (l >= 99) return 0;
  if (l <= 17) return Math.round(280 + Math.pow(l, 1.98) * 92);
  const r17 = 280 + Math.pow(17, 1.98) * 92;
  if (l <= 25) return Math.round(r17 + Math.pow(l - 17, 1.55) * 3150);
  const r25 = r17 + Math.pow(8, 1.55) * 3150;
  if (l <= 35) return Math.round(r25 + Math.pow(l - 25, 1.55) * 3450);
  const r35 = r25 + Math.pow(10, 1.55) * 3450;
  if (l <= 59) return Math.round(r35 + Math.pow(l - 35, 1.62) * 4280);
  const r59 = r35 + Math.pow(24, 1.62) * 4280;
  if (l <= 79) return Math.round(r59 + Math.pow(l - 59, 1.58) * 13800);
  const r79 = r59 + Math.pow(20, 1.58) * 13800;
  if (l <= 87) return Math.round(r79 + Math.pow(l - 79, 1.85) * 66500);
  const r87 = r79 + Math.pow(8, 1.85) * 66500;
  if (l <= 92) return Math.round(r87 + Math.pow(l - 87, 1.95) * 245000);
  const r92 = r87 + Math.pow(5, 1.95) * 245000;
  return Math.round(r92 + Math.pow(l - 92, 2.25) * 1950000);
}

export function calcLevelXpEfficiencyV4(cLvl: number, mLvl: number): number {
  const heroL = Math.max(1, cLvl || 1);
  const mobL = Math.max(1, mLvl || 1);
  const diff = heroL - mobL;
  let diffMult = 1.0;
  if (diff > 5) {
    const overCliff: Record<number, number> = { 6: 0.81, 7: 0.62, 8: 0.43, 9: 0.24, 10: 0.05, 11: 0.02, 12: 0.01 };
    diffMult = overCliff[diff] ?? 0;
  } else if (diff < -5) {
    const gap = -diff;
    const underHigh: Record<number, number> = { 6: 0.88, 7: 0.75, 8: 0.58, 9: 0.4, 10: 0.24 };
    diffMult = underHigh[gap] ?? Math.max(0.05, 0.24 * Math.pow(0.75, gap - 10));
  }
  if (diffMult <= 0) return 0;
  const highMult = heroL >= 85 ? Math.max(0.032, 0.58 * Math.pow(0.83, heroL - 84)) : heroL >= 75 ? Math.pow(0.945, heroL - 74) : 1.0;
  return diffMult * highMult;
}

export function buildVirtualWaypointNodeV4(sl: any): any {
  const diffSpec = ensureSlotDifficultyFields(sl);
  const wpInfo = ensureSlotWaypointFields(sl);
  const wp = getWaypointByIdV42(sl?.activeWaypointId)
    || WAYPOINT_HUNT_ZONES_V42.find((w) => wpInfo.unlockedActs.includes(w.act))
    || WAYPOINT_HUNT_ZONES_V42[0];
  const diff = normalizeWaypointDifficultyV42(diffSpec?.id ?? sl?.difficulty);
  const lvl = getWaypointBaseLevelV42(wp, diff);
  return {
    nodeId: wp.waypointId,
    waypointId: wp.waypointId,
    depth: wp.depth,
    act: wp.act,
    type: wp.type,
    name: wp.label,
    lvl,
    stageKey: wp.stageKey,
    noImmuneElements: wp.noImmuneElements,
    monsterIds: wp.monsterIds,
    namedMiCatalogIds: wp.namedMiCatalogIds,
    xpMult: wp.xpMult,
    mod: wp.mod,
    nextNodeIds: [],
    cleared: true,
    isDirectWaypoint: true,
  };
}
