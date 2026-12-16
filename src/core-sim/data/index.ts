/**
 * Pure JSON Config Loader & Hydrator (`src/core-sim/data/index.ts`)
 * Loads 79 Bases, 33 Runes, 41 Runewords, 57 Uniques, 40 Set Items, 14 Jewels,
 * 69 Affixes, 8 Masteries / 56 Keystones, 4 Mercenaries, and 20 Ecological Monsters.
 */
import basesJson from './bases.json';
import runesJson from './runes.json';
import runewordsJson from './runewords.json';
import uniquesJson from './uniques.json';
import setsJson from './sets.json';
import jewelsJson from './jewels.json';
import affixesJson from './affixes.json';
import masteriesJson from './masteries.json';
import mercenariesJson from './mercenaries.json';
import monstersJson from './monsters.json';
import { randInt, uid, shuffleArrayUniform } from '../formulas/animBreakpoints';
import { getDualClassTitleV4, getMasteryPluginV2 } from '../v4/hostSession/shellMasteryProjectionV4';

export const BASES: Record<string, any> = basesJson.BASES;
export const CLAW_BASE_IDS: string[] = basesJson.CLAW_BASE_IDS;
export const WARRIOR_DUAL_WIELD_BASE_IDS: string[] = (basesJson as any).WARRIOR_DUAL_WIELD_BASE_IDS || [
  'crystal_sword', 'dimensional_blade', 'phase_blade', 'penitent_chainblade', 'colossus_blade', 'flail', 'knout'
];
export const HAND_XBOW_BASE_IDS: string[] = (basesJson as any).HAND_XBOW_BASE_IDS || [
  'inquisitor_hand_xbow', 'purifier_twin_repeater'
];
export const BOW_QUIVER_ONLY_BASE_IDS: string[] = [
  'hunter_bow', 'razor_bow', 'hydra_bow', 'grand_matron_bow', 'repeater_xbow'
];
export const QUIVER_BASE_IDS: string[] = [
  'hunting_quiver', 'razor_quiver', 'bladed_quiver'
];
export const TWO_HANDED_NO_OFFHAND_BASE_IDS: string[] = [
  'elder_feral_staff', 'primal_thunder_halberd'
];

export function isItemBowQuiverOnly(item: any): boolean {
  if (!item || !item.baseId) return false;
  return BOW_QUIVER_ONLY_BASE_IDS.includes(item.baseId);
}

export function isItemQuiverOffhand(item: any): boolean {
  if (!item || !item.baseId) return false;
  return QUIVER_BASE_IDS.includes(item.baseId) || BASES[item.baseId]?.subType === 'quiver';
}

export function isItemTwoHandedNoOffhand(item: any, primaryMastery = 'storm_sorcery'): boolean {
  if (!item) return false;
  if (item.isTwoHandedItem || item.uniqueId === 'uniq_naj_tele_staff') return true;
  const b = BASES[item.baseId];
  if (!b) return false;
  if (TWO_HANDED_NO_OFFHAND_BASE_IDS.includes(item.baseId)) return true;
  if (b.subType === 'polearm' || b.subType === 'spear' || b.subType === 'staff') return true;
  // 承袭经典野蛮人/荆棘苦修者双手巨剑单持/双持特权：其他职业拿巨神之刃视为双手握持不可挂副手
  if (item.baseId === 'colossus_blade' && primaryMastery !== 'zealot_penitent') return true;
  return false;
}

export function checkWeaponOffhandPairCompat(
  mainItem: any,
  offItem: any,
  primaryMastery = 'storm_sorcery'
): { ok: boolean; reason: string; lockBadge: string } {
  if (mainItem && isItemTwoHandedNoOffhand(mainItem, primaryMastery)) {
    const mName = mainItem.displayName || BASES[mainItem.baseId]?.name || '双手武器';
    if (offItem) {
      return {
        ok: false,
        reason: `双手武器限制：主手已握持双手兵刃【${mName}】，无法同时装备任何副手物品`,
        lockBadge: '双手武器占用副手'
      };
    }
    return { ok: true, reason: '', lockBadge: '双手武器占用副手' };
  }
  if (mainItem && isItemBowQuiverOnly(mainItem)) {
    const mName = mainItem.displayName || BASES[mainItem.baseId]?.name || '弓弩';
    if (offItem && !isItemQuiverOffhand(offItem)) {
      return {
        ok: false,
        reason: `弓弩副手限制：主手装备【${mName}】时，副手仅限挂载【箭袋】，不可持盾、法器或双持武器`,
        lockBadge: '弓弩副手·仅限箭袋'
      };
    }
    return { ok: true, reason: '', lockBadge: '弓弩副手·仅限箭袋' };
  }
  if (offItem && isItemQuiverOffhand(offItem)) {
    const oName = offItem.displayName || BASES[offItem.baseId]?.name || '箭袋';
    const mainIsBowOrXbow = !mainItem || isItemBowQuiverOnly(mainItem) || HAND_XBOW_BASE_IDS.includes(mainItem.baseId);
    if (!mainIsBowOrXbow) {
      return {
        ok: false,
        reason: `箭袋搭配限制：【${oName}】仅限主手装备弓或弩时挂载（持标枪/近战/法器时副手请配盾牌或魂匣）`,
        lockBadge: ''
      };
    }
  }
  return { ok: true, reason: '', lockBadge: '' };
}

export function isOffhandDualWieldEligible(baseId: string, primaryMastery: string): boolean {
  if (!baseId) return false;
  if (primaryMastery === 'shadow_assassin' && CLAW_BASE_IDS.includes(baseId)) return true;
  if (primaryMastery === 'zealot_penitent' && WARRIOR_DUAL_WIELD_BASE_IDS.includes(baseId)) return true;
  if (primaryMastery === 'valkyrie_ranger' && HAND_XBOW_BASE_IDS.includes(baseId)) return true;
  return false;
}

export const JAVELIN_OR_SPEAR_BASE_IDS: string[] = [
  'titan_matriarch_jav'
];

export function isItemRangedBowOrXbow(item: any): boolean {
  if (!item || !item.baseId) return false;
  return BOW_QUIVER_ONLY_BASE_IDS.includes(item.baseId) || HAND_XBOW_BASE_IDS.includes(item.baseId);
}

export function isItemJavelinOrSpear(item: any): boolean {
  if (!item || !item.baseId) return false;
  if (JAVELIN_OR_SPEAR_BASE_IDS.includes(item.baseId)) return true;
  const sub = BASES[item.baseId]?.subType;
  return sub === 'spear' || sub === 'polearm';
}

export function isItemMeleeWeapon(item: any): boolean {
  if (!item || !item.baseId) return false;
  if (isItemRangedBowOrXbow(item) || JAVELIN_OR_SPEAR_BASE_IDS.includes(item.baseId)) return false;
  const b = BASES[item.baseId];
  if (!b || b.slot !== 'weapon') return false;
  return b.subType === 'sword' || b.subType === 'mace' || b.subType === 'polearm' || b.subType === 'spear';
}

export function isItemDruidFeralMeleeWeapon(item: any): boolean {
  if (!item || !item.baseId || item.ethBroken) return false;
  if (isItemMeleeWeapon(item)) return true;
  const b = BASES[item.baseId];
  return Boolean(b && b.slot === 'weapon' && b.subType === 'staff');
}

export function getMasteryRouteWeaponRule(
  primaryMastery: string,
  doctrineCode = 'A'
): {
  enforced: boolean;
  reqLabel: string;
  shortPop: string;
  routeTitle: string;
  restrictedSkills: string[];
  matches: (item: any) => boolean;
} {
  const doc = doctrineCode === 'B' ? 'B' : 'A';
  if (primaryMastery === 'valkyrie_ranger') {
    if (doc === 'A') {
      return {
        enforced: true,
        reqLabel: '弓或弩',
        shortPop: '需装备弓弩!',
        routeTitle: '路线A·物理风之力弓马',
        restrictedSkills: ['static_field', 'chain_light', 'light_bolt'],
        matches: (it: any) => Boolean(it && !it.ethBroken && isItemRangedBowOrXbow(it))
      };
    }
    return {
      enforced: true,
      reqLabel: '标枪或战矛',
      shortPop: '需装备标枪!',
      routeTitle: '路线B·泰坦雷霆标枪马',
      restrictedSkills: ['static_field', 'chain_light', 'light_bolt'],
      matches: (it: any) => Boolean(it && !it.ethBroken && isItemJavelinOrSpear(it))
    };
  }
  if (primaryMastery === 'shadow_assassin' && doc === 'B') {
    return {
      enforced: true,
      reqLabel: '刺客武学拳爪',
      shortPop: '需装备拳爪!',
      routeTitle: '路线B·凤凰武学影刃',
      restrictedSkills: ['static_field', 'chain_light', 'light_bolt'],
      matches: (it: any) => Boolean(it && !it.ethBroken && CLAW_BASE_IDS.includes(it.baseId))
    };
  }
  if (primaryMastery === 'zealot_penitent') {
    return {
      enforced: true,
      reqLabel: '近战兵刃',
      shortPop: '需近战武器!',
      routeTitle: doc === 'B' ? '路线B·沸血舍身重击' : '路线A·亚瑞特双刃旋风',
      restrictedSkills: ['static_field', 'chain_light', 'light_bolt'],
      matches: (it: any) => Boolean(it && !it.ethBroken && isItemMeleeWeapon(it))
    };
  }
  if (primaryMastery === 'holy_crusader' && doc === 'B') {
    return {
      enforced: true,
      reqLabel: '近战剑锤兵刃',
      shortPop: '需近战武器!',
      routeTitle: '路线B·狂热圣剑盾击',
      restrictedSkills: ['chain_light', 'light_bolt'],
      matches: (it: any) => Boolean(it && !it.ethBroken && isItemMeleeWeapon(it))
    };
  }
  if (primaryMastery === 'primal_druid' && doc === 'B') {
    return {
      enforced: true,
      reqLabel: '近战或铁木变形兵刃',
      shortPop: '需近战兵刃!',
      routeTitle: '路线B·太古狼熊变形王',
      restrictedSkills: ['static_field', 'chain_light', 'light_bolt'],
      matches: (it: any) => isItemDruidFeralMeleeWeapon(it)
    };
  }
  return {
    enforced: false,
    reqLabel: '任意本职法器或兵刃',
    shortPop: '',
    routeTitle: '',
    restrictedSkills: [],
    matches: () => true
  };
}

export function checkMasteryRouteWeaponEquipAllowed(
  primaryMastery: string,
  doctrineCode: string,
  item: any
): { ok: boolean; reason: string } {
  if (!item || BASES[item.baseId]?.slot !== 'weapon') return { ok: true, reason: '' };
  const rule = getMasteryRouteWeaponRule(primaryMastery, doctrineCode);
  if (!rule.enforced) return { ok: true, reason: '' };
  if (rule.matches(item)) return { ok: true, reason: '' };
  const switchHint = primaryMastery === 'valkyrie_ranger'
    ? `（如需使用该武器，请先在【角色加点】页切换至${doctrineCode === 'B' ? '路线A·物理风之力弓马' : '路线B·泰坦雷霆标枪马'}）`
    : '';
  return {
    ok: false,
    reason: `流派专武限制：当前【${rule.routeTitle}】主手仅限装备【${rule.reqLabel}】${switchHint}`
  };
}

export function checkMasteryWeaponRequirement(
  primaryMastery: string,
  doctrineCode: string,
  skillKind: string,
  mainWeaponItem: any
): { ok: boolean; reason: string; shortPop: string; reqLabel: string } {
  const rule = getMasteryRouteWeaponRule(primaryMastery, doctrineCode);
  if (!rule.enforced || !rule.restrictedSkills.includes(skillKind)) {
    return { ok: true, reason: '', shortPop: '', reqLabel: rule.reqLabel };
  }
  if (rule.matches(mainWeaponItem)) {
    return { ok: true, reason: '', shortPop: '', reqLabel: rule.reqLabel };
  }
  return {
    ok: false,
    reason: `【${rule.routeTitle}】需主手装备【${rule.reqLabel}】方可施放该专精技能`,
    shortPop: rule.shortPop,
    reqLabel: rule.reqLabel
  };
}

export function isMasteryRouteWeaponSatisfied(
  primaryMastery: string,
  doctrineCode: string,
  mainWeaponItem: any
): boolean {
  const rule = getMasteryRouteWeaponRule(primaryMastery, doctrineCode);
  if (!rule.enforced) return true;
  return Boolean(rule.matches(mainWeaponItem));
}
export const PELT_OR_HELM_SUBTYPES: string[] = basesJson.PELT_OR_HELM_SUBTYPES;
export const BASE_CLASS_RESTRICTIONS: Record<string, string[]> = basesJson.BASE_CLASS_RESTRICTIONS;
export const ITEM_CLASS_RESTRICTION_OVERRIDES: Record<string, string[] | null> = basesJson.ITEM_CLASS_RESTRICTION_OVERRIDES;
export const BASE_TIER_UPGRADE_CHAIN: Record<string, { to: string; stage: number }> = basesJson.BASE_TIER_UPGRADE_CHAIN;
export const ELITE_BASE_UPGRADE_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(BASE_TIER_UPGRADE_CHAIN).map(([k, v]) => [k, v.to])
);

export const RUNES: any[] = runesJson;
export const RUNE_MAP: Record<string, any> = Object.fromEntries(RUNES.map((r: any) => [r.id, r]));

export function formatRunewordSeqFormula(rwOrSeq: any): string {
  const seq: string[] = Array.isArray(rwOrSeq) ? rwOrSeq : (Array.isArray(rwOrSeq?.seq) ? rwOrSeq.seq : []);
  return seq.map((rid: string) => {
    const r = RUNE_MAP[rid];
    const rawEn = String(rid || '').split('_')[2] || '';
    const en = rawEn ? (rawEn.charAt(0).toUpperCase() + rawEn.slice(1)) : rid;
    return r ? `${r.order}# ${en}` : rid;
  }).join(' + ');
}

export function syncRunewordDescWithSeq(rw: any): string {
  if (!rw) return '';
  const raw = String(rw.desc || '');
  const seqFormula = formatRunewordSeqFormula(rw);
  if (!seqFormula) return raw;
  const colonIdx = raw.indexOf('：');
  if (colonIdx < 0) return raw;
  const prefix = raw.slice(0, colonIdx);
  const afterColon = raw.slice(colonIdx + 1).trim();
  const effParenIdx = afterColon.indexOf('(');
  const effectSuffix = effParenIdx >= 0 ? ` ${afterColon.slice(effParenIdx).trim()}` : '';
  return `${prefix}：${seqFormula}${effectSuffix}`;
}

export const RUNEWORDS: any[] = (runewordsJson as any[]).map((rw: any) => ({
  ...rw,
  desc: syncRunewordDescWithSeq(rw),
}));
export const UNIQUES: any[] = uniquesJson;

export const SET_ITEMS: any[] = setsJson.SET_ITEMS;
export const TAL_RASHA_GLOBAL_TIERS: any[] = setsJson.TAL_RASHA_GLOBAL_TIERS;
export const SET_FAMILIES: Record<string, any> = setsJson.SET_FAMILIES;

export const HORADRIC_JEWELS: any[] = jewelsJson.HORADRIC_JEWELS;
export const JEWEL_MAP: Record<string, any> = Object.fromEntries(HORADRIC_JEWELS.map((j: any) => [j.id, j]));
export const RARE_JEWEL_PREFIXES: string[] = jewelsJson.RARE_JEWEL_PREFIXES;
export const RARE_JEWEL_SUFFIXES: string[] = jewelsJson.RARE_JEWEL_SUFFIXES;
export const RARE_JEWEL_AFFIX_POOL: any[] = jewelsJson.RARE_JEWEL_AFFIX_SPECS.map((sp: any) => ({
  ...sp,
  tag: (v: number) => String(sp.tagTemplate).replace('{v}', String(v)),
}));

export const STAT_LABELS: Record<string, string> = affixesJson.STAT_LABELS;
export const AFFIX_POOL: any[] = affixesJson.AFFIX_POOL;
export const ATLAS_NODES: any[] = affixesJson.ATLAS_NODES;
export const DIFFICULTY_TIERS: Record<string, any> = affixesJson.DIFFICULTY_TIERS;
export const WAYPOINT_HUNT_ZONES: any[] = affixesJson.WAYPOINT_HUNT_ZONES;

export const MERC_ARCHETYPES: Record<string, any> = mercenariesJson;

export const MASTERY_DEFS: Record<string, any> = masteriesJson.MASTERY_DEFS;
for (const [mKey, mObj] of Object.entries(MASTERY_DEFS)) {
  const v4Plug = getMasteryPluginV2(mKey);
  if (v4Plug && mObj && typeof mObj === 'object') {
    mObj.name = v4Plug.name;
    mObj.short = v4Plug.shortName;
  }
}
export const MASTERY_DAMAGE_PROFILES: Record<string, any> = masteriesJson.MASTERY_DAMAGE_PROFILES;
export const DUAL_CLASS_TITLES: Record<string, string> = masteriesJson.DUAL_CLASS_TITLES;
export const KEYSTONE_MAP: Record<string, any> = masteriesJson.KEYSTONE_MAP;
export const SECONDARY_DOCTRINES: Record<string, any> = masteriesJson.SECONDARY_DOCTRINES;
export const ROUTE_DAMAGE_GUIDE: Record<string, any> = masteriesJson.ROUTE_DAMAGE_GUIDE;
export const SEC_ROUTE_DAMAGE_GUIDE: Record<string, any> = masteriesJson.SEC_ROUTE_DAMAGE_GUIDE;
export const PRI_DOCTRINE_SYNERGY: Record<string, any> = masteriesJson.PRI_DOCTRINE_SYNERGY;
export const SEC_PASSIVE_SYNERGY: Record<string, any> = masteriesJson.SEC_PASSIVE_SYNERGY;
export const PRI_ROUTE_ELEMENTS: Record<string, any> = masteriesJson.PRI_ROUTE_ELEMENTS;
export const SEC_ROUTE_ELEMENTS: Record<string, any> = masteriesJson.SEC_ROUTE_ELEMENTS;
export const ELEMENT_NAMES_CN: Record<string, string> = masteriesJson.ELEMENT_NAMES_CN;

// Hydrate dynamic effectFn formatters onto pure JSON skill kits & route overrides
const SKILL_EFFECT_FNS: Record<string, Record<string, (rk: number) => string>> = {
  storm_sorcery: {
    curse_lr: (rk) => `维持 ${(14 + rk * 0.4).toFixed(1)}s 法力分担 ${24 + rk}% 受击伤，每10帧自动劈落感电雷霆 (-${26 + rk}%敌抗)`,
    static_field: (rk) => `女巫唯一专属：瞬间按当前生命比例削减 ${(14 + rk * 0.35).toFixed(1)}% 血量 (地狱下限52%)`,
  },
  necrotic_artifice: {
    curse_lr: (rk) => `死灵正统双咒：剥离敌群 -${48 + Math.round(rk * 1.2)}% 全抗并迟缓 -30% 攻速，持续 ${(20 + rk * 0.6).toFixed(1)}s`,
    static_field: (rk) => `传染持续 8 秒剧毒蚀骨 DoT（每5帧跳毒伤并锁死回血），同时凝结 ${160 + rk * 22} 点白骨吸收盾`,
  },
  horadric_arcanist: {
    curse_lr: (rk) => `展开 ${(12 + rk * 0.4).toFixed(1)}s 时空棱镜界：敌群攻速减慢 32%，并将炉温直接校准锁入 68° 恒温减2帧超频带(超频+${22 + rk}%)`,
    static_field: (rk) => `炉温 ≥82 稳态触发：仅微泄20热量(不断档-2帧超频!)轰出必暴且无视50%正抗性的全排星霜棱镜激光(威力+${rk * 4}%)，回蓝24%`,
  },
  zealot_penitent: {
    curse_lr: (rk) => `0蓝战吼 ${(16 + rk * 0.5).toFixed(1)}s：临时赋予护盾生命 +${18 + rk}%、削敌物抗 -${35 + rk}% 并标记挖尸率`,
    static_field: (rk) => `苦修怒气 ≥55 触发：消耗55怒气轰出纯魔破物免重斩(威力+${rk * 4}%)，必出压碎CB与6秒撕裂大流血`,
  },
  holy_crusader: {
    curse_lr: (rk) => `维持 ${(16 + rk * 0.5).toFixed(1)}s 神圣之盾：满格挡反震圣光新星，并在场辐射 -${34 + rk}% 信念破抗光环`,
    static_field: (rk) => `铺设 10 秒奉献圣火（每8帧对全体恶魔跳神圣纯魔伤），并立即治疗主角与随从 ${14 + Math.floor(rk * 0.6)}% 生命`,
  },
  shadow_assassin: {
    curse_lr: (rk) => `后排安全距离一次性补设 2 座独立哨卫塔(上限5座 · 哨卫威力+${rk * 4}%)，自动齐射雷光并引爆尸骸`,
    static_field: (rk) => `攒满 3 层机关超载充能触发：远程投掷火焰爆震簇弹并号令场上全部哨卫塔立即超载齐射(威力+${rk * 5}%)`,
  },
  valkyrie_ranger: {
    curse_lr: (rk) => `标记敌群死穴 ${(14 + rk * 0.4).toFixed(1)}s：受暴击率 +${20 + rk}%、抗性 -${28 + rk}% 并刷新前排女武神嘲讽`,
    static_field: (rk) => `向敌阵倾泻持续 9 秒高空霜火箭雨（每6帧独立打击全体恶魔并迟缓25%攻速 · 箭雨威力+${rk * 4}%）`,
  },
  primal_druid: {
    curse_lr: (rk) => `凝结 ${220 + rk * 28} 点极地飓风吸收护盾抵消受击伤害，并持续冻伤减抗 -${26 + rk}%`,
    static_field: (rk) => `吹响兽王号角(5s冷却)：驱动狂狼与灰熊立即发动双倍伤害协同扑杀(威力+${rk * 5}%)、震晕推条与大流血`,
  },
};

const DOCTRINE_B_OVERRIDE_EFFECT_FNS: Record<string, Record<string, (rk: number) => string>> = {
  horadric_arcanist: {
    util0: (rk) => `展开 ${(13 + rk * 0.4).toFixed(1)}s 引力折跃护盾：凝结 ${220 + rk * 28} 点视界吸收盾(+15%引力减伤)，聚拢推条敌群、剥离 -${35 + rk}% 火/物抗并猛灌 +22 炉温`,
    util1: (rk) => `熔炉热量 ≥80 沸点触发：倾泻全部炉温引爆超新星日冕核爆(火+物取低抗 · 威力+${rk * 5}% · 附最大6.5%生命压碎重创)并凝结18%熔火护盾`,
  },
  shadow_assassin: {
    util0: (rk) => `开启 ${(15 + rk * 0.5).toFixed(1)}s 影散与速度爆发：凝结暗影吸收护盾、净化诅咒并立即获得 +1 颗武学聚气球`,
    util1: (rk) => `攒满 3 颗武学聚气球触发：消耗3球贴脸轰出5段双龙爪压碎飞踢与三系凤凰爆破(威力+${rk * 5}%)`,
  },
  valkyrie_ranger: {
    util0: (rk) => `标记敌群感电死穴 ${(14 + rk * 0.4).toFixed(1)}s：受暴击率 +${20 + rk}%、抗性 -${28 + rk}% 并刷新前排女武神持矛嘲讽`,
    util1: (rk) => `向敌阵高空投射持续 9 秒雷云风暴标（每6帧降下天罚雷矛打击全体恶魔并麻痹迟缓25%攻速 · 雷暴威力+${rk * 4}%）`,
  },
  primal_druid: {
    util0: (rk) => `激发太古狼熊战躯：凝结 ${260 + rk * 32} 点野性厚皮护盾、赋予嗜血偷命并震慑敌群减抗 -${28 + rk}%`,
  },
};

export const MASTERY_SKILL_KITS: Record<string, any> = JSON.parse(JSON.stringify(masteriesJson.MASTERY_SKILL_KITS_RAW));
for (const [mKey, kit] of Object.entries(MASTERY_SKILL_KITS)) {
  const fnMap = SKILL_EFFECT_FNS[mKey] || {};
  for (const [skKey, fn] of Object.entries(fnMap)) {
    if (kit.skills?.[skKey]) kit.skills[skKey].effectFn = fn;
  }
}

export const MASTERY_DOCTRINES: Record<string, any> = JSON.parse(JSON.stringify(masteriesJson.MASTERY_DOCTRINES_RAW));
for (const [mKey, docs] of Object.entries(MASTERY_DOCTRINES)) {
  const bFns = DOCTRINE_B_OVERRIDE_EFFECT_FNS[mKey];
  if (bFns && docs?.B?.overrideKit) {
    for (const [uKey, fn] of Object.entries(bFns)) {
      if (docs.B.overrideKit[uKey]) docs.B.overrideKit[uKey].effectFn = fn;
    }
  }
}

export function getSecondaryDoctrineSpec(sec: string, secDoc = 'A'): any {
  const fam = SECONDARY_DOCTRINES[sec] || SECONDARY_DOCTRINES.storm_sorcery;
  return (secDoc === 'B' ? fam.B : fam.A) || fam.A;
}

export const SECONDARY_SUPPORT_SKILLS: Record<string, any> = Object.fromEntries(
  Object.entries(SECONDARY_DOCTRINES).map(([k, v]: [string, any]) => [k, v.A.nodes])
);

export const MONSTER_ECOLOGY_DATA = monstersJson;

export function formatStatLine(stat, val, hostItem = null) {
  if (stat === 'convert_phys_to_cold') return `★跨系转伤【凛冬夜刃】：物理与武学主攻 ${val}% 转化为【❄️冰冷伤害】(吃破冰/冰增伤/元素超载并附加霜冻)`;
  if (stat === 'convert_to_poison') return `★跨系转伤【蚀骨毒舞】：物理/武学/炎雷主攻 ${val}% 转化为【☣️剧毒酸蚀伤害】(吃破毒/元素超载并禁疗)`;
  if (stat === 'convert_phys_to_fire') return `★跨系转伤【炎誓裁决】：物理旋风/盾击主攻 ${val}% 转化为【🔥神圣烈焰伤害】(吃破火/火增伤/元素超载)`;
  if (stat === 'proc_primal_strike_pct') return `⚡ 原初打击 (Primal Strike)：双手近战 ${val}% 引爆【原初雷霆链】(同享武器白字ED与闪电法伤双乘区)`;
  if (stat === 'inquisitor_seal_lvl') return `🔯 审判官封印 (Lv.${val})：战斗中在脚下展开 12s【审判封印阵】(常驻定额伤害吸收 +15%全抗 +22%阵内增伤)`;
  if (stat === 'wps_explosive_rounds_pct') return `💥 武器池触发 (WPS)：攻击时 ${val}% 发射【爆裂火雷弹】贯通溅射 3 名目标 (双弩可叠加触发率)`;
  if (stat === 'rata_thorns_pct') return `🛡 荆棘护甲转攻 (RATA)：将总防御与盾格挡反伤按 ${val}% 折算直接附加至近战/盾击/祝锤点伤，且反震无冷却`;
  if (stat === 'spell_vamp_pct') return `🩸 法术伤害吸血 (ADCtH)：造成的法术与领域伤害按 ${val}% 虹吸转化为生命值 (法坦站桩核心)`;
  if (stat === 'mi_venom_whirl_nova') return `★魔神特绿异变【安达利尔毒旋】：旋风/双爪每击附加蚀骨毒雾，每第 3 击必爆全场【剧毒新星】`;
  if (stat === 'mi_duriel_holy_freeze') return `★魔神特绿异变【督瑞尔寒壳】：常驻神圣冰冻力场(敌群攻速-28%)，且盾击/祝锤附带极寒碎冰重创`;
  if (stat === 'mi_storm_wolf_chain') return `★魔神特绿异变【墨菲斯托雷狼】：狂狼/灰熊扑杀与龙卷风 100% 引爆憎恨连锁闪电`;
  if (stat === 'mi_hellfire_laser_hose') return `★魔神特绿异变【恐惧狱火】：排箭/手弩与哨卫齐射额外迸发红电吐息贯通全排`;
  if (stat === 'mi_baal_rift_tentacle') return `★魔神特绿异变【巴尔虚空触须】：法术主攻命中召唤世界之石触须倒推 18% 读条并虹吸 4% 法力`;
  if (stat === 'proc_decrepify_on_hit') return `⚡ 击中时有 ${val}% 概率施展【衰老诅咒】(敌人物抗-50% / 攻速-30%)`;
  if (stat === 'proc_lifetap_on_hit') return `🩸 击中时有 ${val}% 概率施展【偷取生命】(攻击受咒目标直回 5.5% 生命)`;
  if (stat === 'proc_frozen_orb_on_hit') return `❄️ 击中时有 ${val}% 概率迸发【极寒冰封球】旋转冰刺弹幕`;
  if (stat === 'proc_frozen_orb_on_cast') return `❄️ 施法/命中时 ${val}% 概率迸发【极寒冰封球】冰缓全场`;
  if (stat === 'proc_meteor_on_cast') return `☄️ 施法/命中时 ${val}% 概率降下【九天陨石火雨】范围轰炸`;
  if (stat === 'proc_firestorm_on_hit') return `🔥 攻击/施法 ${val}% 概率倾泻【地狱火风暴】烈焰浪潮`;
  if (stat === 'proc_chain_lightning_on_hit') return `⚡ 击中时有 ${val}% 概率迸发【高压连锁闪电】多段跳跃`;
  if (stat === 'proc_chain_lightning_on_kill') return `⚡ 击杀恶魔时 ${val}% 概率引爆【雷霆风暴链】`;
  if (stat === 'proc_poison_nova_on_kill') return `☣️ 击杀恶魔时 ${val}% 概率爆发 Lv.20【剧毒新星】洗地`;
  if (stat === 'proc_poison_nova_when_struck') return `☣️ 被击中时 ${val}% 概率反噬爆发【蚀骨剧毒新星】`;
  if (stat === 'proc_foh_when_struck') return `🌩 被击中时 ${val}% 概率降下【天堂之拳】天罚圣雷`;
  if (stat === 'proc_decrepify_when_struck') return `💀 被击中时 ${val}% 概率扩散【衰老诅咒】破甲减速`;
  if (stat === 'proc_phase_blink_when_struck') return `✦ 被击中时 ${val}% 概率【奥术相位闪现】(免硬直+凝15%法力护盾)`;
  if (stat === 'proc_holy_nova_when_struck') return `✴️ 受击或格挡时 ${val}% 概率反震【神圣冲击新星】`;
  if (stat === 'proc_phoenix_chaos_on_hit') return `🦅 击中时有 ${val}% 概率引爆【凤凰冰火雷三系混沌爆】`;
  if (stat === 'proc_bonespear_on_cast') return `🦴 施法时有 ${val}% 概率齐射【白骨魂矛群】纯魔贯穿`;
  if (stat === 'proc_tornado_knock_on_hit') return `🌪 击中时有 ${val}% 概率卷起【破阵飓风】贯穿推条 45%`;
  if (stat === 'holy_shock_aura_lvl') return `装备时赋予 ${val} 级神圣冲击灵气 (周期脉冲全场闪电雷击，多件可叠加等级)`;
  if (stat === 'redemption_aura_lvl') return `装备时赋予 ${val} 级救赎灵气 (击杀超度亡魂立即回复 12% 生命与法力)`;
  if (stat === 'sanctuary_aura_lvl') return `装备时赋予 ${val} 级庇护所星辰灵气 (脉冲星火击退恶魔并无视其正物抗)`;
  if (stat === 'prayer_cleanse_aura') return `赋予祈祷与净化协同灵气 (全队每秒回血并双倍速驱散诅咒与冰缓)`;
  if (stat === 'chilling_armor_proc') return `受击时激发 Lv.15【寒冰装甲】(+18%总防御并冰冷迟缓攻击者)`;
  if (stat === 'ks_elem_overload') return `★基石【元素超载】：暴击倍率锁定 1.0×，元素与纯魔技能总伤害独立 ×1.38`;
  if (stat === 'ks_mind_over_matter') return `★基石【心灵昇华】：所受伤害的 ${val}% 优先由法力抵消 (1点法力抵1.6点伤害)`;
  if (stat === 'ks_charge_preserve_pct') return `★无相聚气：终结技释放时有 ${val}% 概率保留全部聚气球/超载层数`;
  if (stat === 'ks_blood_magic') return `★基石【血肉祭礼】：技能零法力消耗，改为燃烧 2% 当前生命施放`;
  if (stat === 'ks_merc_bond') return `★基石【授印同心】：契约随从全伤害 ×1.65、攻速+25%、物免+12%，并共享主角诅咒与撕裂`;
  if (stat === 'set_req_reduce') return `👑 赫拉迪姆皇家华戒特权：所有已穿 ≥2 件的职业套装激活门槛 -${val} 件 (最低2件直享满套！)`;
  if (stat === 'arcane_overclock_pct') return `+${val}% 奥术超频与星轨炉温增幅 (放大法系/秘术超频与核爆威力)`;
  if (stat === 'blood_fury_mult_pct') return `+${val}% 沸血狂怒与舍身处决增幅 (放大苦修/变形近战与低血狂暴乘区)`;
  if (stat === 'martial_sentry_sync_pct') return `+${val}% 武学聚气与机关构装共鸣 (同步强化哨卫/聚气/标枪裂变/铁魔)`;
  if (stat === 'cross_skill_cdr_pct') return `+${val}% 副专精跨界技急速与威力 (缩短30%副系主动技冷却并增伤)`;
  if (stat === 'fanaticism_aura_lvl') return `装备时赋予 ${val} 级狂热灵气 (全队攻速+35% / 增伤+288%)`;
  if (stat === 'pierce_arrow_pct') return `+${val}% 穿刺攻击 (箭矢穿透前排二次折返)`;
  if (stat === 'enemy_light_res_pierce') return `-${Math.abs(val)}% 敌人闪电抗性`;
  if (stat === 'conviction_aura_lvl') return `装备时赋予 ${val} 级信念灵气 (-85%敌抗)`;
  if (stat === 'meditation_aura_lvl') return `装备时赋予 ${val} 级冥思灵气 (高速回蓝)`;
  if (stat === 'teleport_oskill') return `+${val} 传送 (全职业零消耗折跃 · 解锁越层/斩首/TP救随从)`;
  if (stat === 'teleport_charges') {
    const cur = (hostItem && typeof hostItem.curTeleCharges === 'number') ? hostItem.curTeleCharges : val;
    return `等级 1 传送术 (${cur}/${val} 聚气 · 挂副手可越层/飞图/TP救随从)`;
  }
  if (stat === 'shadow_ambush') return `+${val} 暗影突袭 (无视侍从直斩首领 · 开场2.15倍破甲背刺)`;
  if (stat === 'cannot_be_frozen') return '无法冰冻 (免疫冰冷攻击与神圣冰冻35%帧率迟缓)';
  if (stat === 'indestructible') return '永不磨损 (无形装备耐久恒定不灭)';
  if (stat === 'cleansing_lr_proc') return '赋予 Lv.15 净化灵气 (冰冻/诅咒缩减65%) · 受击35%触发降低抵抗';
  if (stat === 'battle_orders_oskill') return `+${val} 战斗体制 (Battle Orders · 大幅乘算血蓝上限)`;
  if (stat === 'flat_grief_damage') return `伤害 +${val} (悔恨无视面板直加绝对伤)`;
  const sign = val >= 0 ? '+' : '';
  const label = STAT_LABELS[stat] || stat;
  if (label.startsWith('+ ')) return `${sign}${val} ${label.slice(2)}`;
  return `${sign}${val}${label}`;
}


export function rollWeightedRuneFromPool(pool) {
  const list = (Array.isArray(pool) && pool.length > 0) ? pool : RUNES;
  let sum = 0;
  for (let i = 0; i < list.length; i++) sum += (list[i].dropWeight || 1);
  let r = Math.random() * sum;
  for (let i = 0; i < list.length; i++) {
    const w = list[i].dropWeight || 1;
    if (r < w) return list[i];
    r -= w;
  }
  return list[0];
}


export function rollProceduralRareJewel(affixCount = null) {
  const cnt = affixCount || (Math.random() < 0.48 ? 4 : 3);
  const shuffled = shuffleArrayUniform(RARE_JEWEL_AFFIX_POOL).slice(0, cnt);
  let ratioSum = 0;
  const mods = [];
  const shortTags = [];
  for (const af of shuffled) {
    const val = af.min + Math.floor(Math.random() * (af.max - af.min + 1));
    ratioSum += af.max > af.min ? (val - af.min) / (af.max - af.min) : 1;
    mods.push([af.stat, val]);
    shortTags.push(af.tag(val));
  }
  const avgRatio = ratioSum / shuffled.length;
  const rollQualityPct = Math.round(avgRatio * 100);
  const isPerfect = cnt >= 4 && avgRatio >= 0.90;
  const pfx = RARE_JEWEL_PREFIXES[Math.floor(Math.random() * RARE_JEWEL_PREFIXES.length)];
  const sfx = RARE_JEWEL_SUFFIXES[Math.floor(Math.random() * RARE_JEWEL_SUFFIXES.length)];
  const baseName = `${pfx}·${sfx}${isPerfect ? ' [★满变黄珠]' : ` [${rollQualityPct}%]`}`;
  return {
    uid: 'rjwl_' + Math.random().toString(36).slice(2, 9) + '_' + Date.now().toString(36).slice(-4),
    tier: 'rare',
    cls: 'q-rare',
    name: baseName,
    short: `❖${shortTags.slice(0, 2).join('/')}`,
    desc: shortTags.join(' · '),
    mods,
    rollQualityPct,
    isPerfect,
    locked: isPerfect
  };
}

const FIXED_JEWEL_STAT_KEYS = new Set([
  'ks_elem_overload', 'ks_blood_magic', 'ks_merc_bond',
  'convert_phys_to_cold', 'convert_to_poison', 'convert_phys_to_fire'
]);

function calcJewelModMinBound(maxVal: number): number {
  if (maxVal <= 1) return maxVal;
  if (maxVal === 5) return 3;
  if (maxVal === 6) return 3;
  if (maxVal === 7) return 4;
  if (maxVal === 10) return 6;
  if (maxVal === 15) return 10;
  if (maxVal === 40) return 26;
  return Math.max(1, Math.round(maxVal * 0.62));
}

function summarizeRolledJewelMod(stat: string, val: number): string {
  if (stat === 'enemy_light_res_pierce') return `-${val}%敌抗`;
  if (stat === 'keystone_synergy_pct') return `+${val}%基石谐振`;
  if (stat === 'arcane_overclock_pct') return `+${val}%奥术超频`;
  if (stat === 'martial_sentry_sync_pct') return `+${val}%构装共鸣`;
  if (stat === 'blood_fury_mult_pct') return `+${val}%沸血狂怒`;
  if (stat === 'enhanced_damage_pct') return `+${val}%ED`;
  if (stat === 'increased_attack_speed') return `+${val}%IAS`;
  if (stat === 'faster_cast_rate') return `+${val}%FCR`;
  if (stat === 'faster_hit_recovery') return `+${val}%FHR`;
  if (stat === 'all_resistances') return `+${val}%全抗`;
  if (stat === 'summon_pack_power_pct') return `+${val}%召唤统御`;
  if (stat === 'crit_deadly_pct') return `+${val}%致命暴击`;
  if (stat === 'spell_vamp_pct') return `+${val}%法术吸血`;
  if (stat === 'rata_thorns_pct') return `${val}%荆棘转攻`;
  if (stat === 'ks_mind_over_matter') return `${val}%法力承伤`;
  if (stat === 'ks_charge_preserve_pct') return `${val}%无相保球`;
  if (stat === 'damage_reduced_pct') return `+${val}%物免`;
  if (stat === 'open_wounds_chance_pct') return `+${val}%撕裂`;
  if (stat === 'life_leech_pct') return `+${val}%吸血`;
  if (stat === 'max_life') return `+${val}生命`;
  if (stat === 'energy') return `+${val}精力`;
  if (stat === 'mana_regen_pct') return `+${val}%回蓝`;
  if (stat === 'proc_chain_lightning_on_kill') return `击杀${val}%雷暴链`;
  if (stat === 'proc_frozen_orb_on_cast') return `施法${val}%冰封球`;
  if (stat === 'proc_meteor_on_cast') return `施法${val}%陨石雨`;
  if (stat === 'proc_poison_nova_on_kill') return `击杀${val}%剧毒新星`;
  if (stat === 'proc_holy_nova_when_struck') return `受击${val}%神圣新星`;
  if (stat === 'ks_elem_overload') return '★元素超载(×1.32总伤)';
  if (stat === 'ks_blood_magic') return '★血肉祭礼(零蓝燃血)';
  if (stat === 'ks_merc_bond') return '★授印同心(随从×1.65)';
  if (stat === 'convert_phys_to_cold') return '★100%转冰冷';
  if (stat === 'convert_to_poison') return '★100%转剧毒';
  if (stat === 'convert_phys_to_fire') return '★100%转烈焰';
  return formatStatLine(stat, val, null);
}

export function rollVariableHoradricJewel(jewelDefOrId: any, forcePerfect = false) {
  const jwl = typeof jewelDefOrId === 'string' ? JEWEL_MAP[jewelDefOrId] : jewelDefOrId;
  const tpl = jwl || HORADRIC_JEWELS[0];
  let varCnt = 0;
  let ratioSum = 0;
  let allAtMax = true;
  const rolledMods: Array<[string, number]> = [];
  const modSummaries: string[] = [];

  for (const [st, maxV] of (tpl.mods || [])) {
    if (FIXED_JEWEL_STAT_KEYS.has(st) || maxV <= 1) {
      rolledMods.push([st, maxV]);
      modSummaries.push(summarizeRolledJewelMod(st, maxV));
      continue;
    }
    const minV = calcJewelModMinBound(maxV);
    const val = forcePerfect ? maxV : randInt(minV, maxV);
    varCnt += 1;
    ratioSum += maxV > minV ? (val - minV) / (maxV - minV) : 1;
    if (val < maxV) allAtMax = false;
    rolledMods.push([st, val]);
    modSummaries.push(summarizeRolledJewelMod(st, val));
  }

  const rollQualityPct = varCnt > 0 ? Math.round((ratioSum / varCnt) * 100) : 100;
  const isPerfect = allAtMax;
  let dynName = String(tpl.name || '赫拉迪姆宝珠');
  let dynShort = String(tpl.short || '❖宝珠');
  if (/^\d+\/\d+\s/.test(dynName) && rolledMods.length >= 2) {
    const pairTag = `${rolledMods[0][1]}/${rolledMods[1][1]}`;
    dynName = dynName.replace(/^\d+\/\d+/, pairTag);
    dynShort = dynShort.replace(/\d+\/\d+/, pairTag);
    if (tpl.id === 'jwl_ruby_fervor') {
      dynShort = `❖${rolledMods[0][1]}ED/${rolledMods[1][1]}IAS`;
    } else if (tpl.id === 'jwl_scintillating') {
      dynShort = `❖${rolledMods[0][1]}全抗/${rolledMods[1][1]}FHR`;
    } else if (tpl.id === 'jwl_primal_pack') {
      dynShort = `❖${rolledMods[0][1]}召唤/${rolledMods[1][1]}暴`;
    }
  }
  const qualSuffix = isPerfect ? ' [★满变]' : ` [${rollQualityPct}%]`;
  return {
    uid: 'vjwl_' + Math.random().toString(36).slice(2, 9) + '_' + Date.now().toString(36).slice(-4),
    baseJewelId: tpl.id,
    tier: tpl.tier || 'unique',
    cls: tpl.cls || (tpl.tier === 'keystone' ? 'q-keystone' : 'q-unique'),
    name: `${dynName}${qualSuffix}`,
    short: `${dynShort}${isPerfect ? '★' : ''}`,
    desc: modSummaries.join(' · '),
    mods: rolledMods,
    rollQualityPct,
    isPerfect,
    locked: Boolean(isPerfect || tpl.tier === 'keystone')
  };
}

export const ORIGINAL_RUNEWORD_IDS = new Set<string>([
  'rw_astral_quiver',
  'rw_pack_pact',
  'rw_perpetual_dusk',
  'rw_astral_overclock',
  'rw_blood_oath',
  'rw_artificer',
  'rw_duality',
  'rw_thunder_pact',
  'rw_primal_tempest',
  'rw_inquisitor_seal',
  'rw_retaliation_bastion',
]);

export function isOriginalRuneword(rwOrId: any): boolean {
  const id = typeof rwOrId === 'string' ? rwOrId : rwOrId?.id;
  return Boolean(id && ORIGINAL_RUNEWORD_IDS.has(id));
}

export const RUNEWORD_SUBTYPE_LABELS: Record<string, string> = {
  body_armor: '胸甲',
  merc_armor: '随从重甲',
  shield: '盾牌',
  helm: '头盔',
  circlet: '头环/权冠',
  merc_helm: '随从头盔',
  polearm: '长柄战戟',
  spear: '长矛/标枪',
  sword: '刀剑',
  mace: '钉锤/连枷',
  orb: '法球/魔杖',
  staff: '双手法杖',
  bow: '弓弩',
  claw: '刺客拳爪',
  quiver: '副手箭袋',
  totem: '魂匣/图腾',
};

export function formatRunewordBaseIdGroupLabel(baseIds: string[], strictOnly = false): string {
  const validIds = Array.isArray(baseIds) ? Array.from(new Set(baseIds.filter(Boolean))) : [];
  if (validIds.length === 0) return '';
  const baseNames = validIds.map(id => {
    const b = BASES[id];
    if (!b || !b.name) return id;
    return String(b.name).split(/\s*[（(]/)[0].trim() || String(b.name);
  });
  const allClaws = validIds.every(id => CLAW_BASE_IDS.includes(id));
  const isFullClawSet = allClaws && CLAW_BASE_IDS.every(cid => validIds.includes(cid));
  const core = allClaws
    ? `${isFullClawSet ? '刺客拳爪' : '指定刺客拳爪'}（${baseNames.join('/')}）`
    : baseNames.join(' / ');
  return strictOnly ? `仅限${core}` : core;
}

export function formatRunewordAllowedBasesLabel(rw: any): string {
  if (!rw) return '对应孔数非魔法底材';
  const baseIds: string[] = Array.isArray(rw.allowedBaseIds) ? rw.allowedBaseIds.filter(Boolean) : [];
  if (baseIds.length > 0 && rw.strictBaseIdsOnly) {
    return formatRunewordBaseIdGroupLabel(baseIds, true);
  }
  const subs: string[] = Array.isArray(rw.allowedSubTypes) ? rw.allowedSubTypes : [];
  const labels: string[] = [];
  for (const st of subs) {
    const lbl = RUNEWORD_SUBTYPE_LABELS[st] || st;
    if (lbl && !labels.includes(lbl)) labels.push(lbl);
  }
  if (baseIds.length > 0) {
    const extraIds = baseIds.filter(id => {
      const b = BASES[id];
      if (!b) return true;
      // 刺客爪在 bases.json 中复用 subType='sword'，但作为专属允许底材需显式合并展示
      if (CLAW_BASE_IDS.includes(id)) return !subs.includes('claw');
      const subLbl = RUNEWORD_SUBTYPE_LABELS[b.subType] || b.subType;
      return !subs.includes(b.subType) && !labels.includes(subLbl);
    });
    const extraLbl = formatRunewordBaseIdGroupLabel(extraIds, false);
    if (extraLbl && !labels.includes(extraLbl)) labels.push(extraLbl);
  }
  return labels.length > 0 ? labels.join(' / ') : '对应孔数非魔法底材';
}

export function calcRuneEquipLevelByOrder(order: number): number {
  const ord = Math.max(1, Math.floor(Number(order) || 1));
  if (ord <= 7) return 15 + Math.max(0, ord - 5);
  if (ord <= 15) return 15 + ord;
  return Math.min(69, 30 + ord);
}

export function calcRunewordEquipLevelInfo(rwOrId: any): {
  reqLvl: number;
  maxRuneOrder: number;
  maxRuneId: string;
  maxRuneName: string;
  hasHelAttrDiscount: boolean;
  starterBaseLv1Eligible: boolean;
  variableModCount: number;
} {
  const rw = typeof rwOrId === 'string' ? RUNEWORDS.find((r: any) => r.id === rwOrId) : rwOrId;
  const seq: string[] = Array.isArray(rw?.seq) ? rw.seq : [];
  let reqLvl = 1;
  let maxRuneOrder = 1;
  let maxRuneId = '';
  let maxRuneName = '';
  let hasHelAttrDiscount = false;
  for (const rid of seq) {
    if (rid === 'rune_15_hel') hasHelAttrDiscount = true;
    const rObj = RUNE_MAP[rid];
    if (!rObj) continue;
    const rl = calcRuneEquipLevelByOrder(rObj.order);
    if (rObj.order >= maxRuneOrder) {
      maxRuneOrder = rObj.order;
      maxRuneId = rid;
      maxRuneName = rObj.name || rid;
    }
    if (rl > reqLvl) reqLvl = rl;
  }
  const variableModCount = Array.isArray(rw?.mods)
    ? rw.mods.filter((m: any) => Array.isArray(m) && Number(m[1]) < Number(m[2])).length
    : 0;
  return {
    reqLvl,
    maxRuneOrder,
    maxRuneId,
    maxRuneName,
    hasHelAttrDiscount,
    starterBaseLv1Eligible: maxRuneOrder <= 13,
    variableModCount,
  };
}

export function formatStatRangeLine(stat: string, mnRaw: number, mxRaw: number, itemArg?: any): string {
  const lo = Math.min(Number(mnRaw ?? 0), Number(mxRaw ?? mnRaw ?? 0));
  const hi = Math.max(Number(mnRaw ?? 0), Number(mxRaw ?? mnRaw ?? 0));
  if (lo === hi) return formatStatLine(stat, lo, itemArg);
  const loStr = formatStatLine(stat, lo, itemArg);
  const hiStr = formatStatLine(stat, hi, itemArg);
  // Splice lo~hi cleanly where the formatted numbers differ (e.g. "+25% 快速施法速度" + "+35% 快速施法速度" -> "+25~35% 快速施法速度")
  let p = 0;
  while (p < loStr.length && p < hiStr.length && loStr[p] === hiStr[p]) p++;
  while (p > 0 && /[0-9.]/.test(loStr[p - 1])) p--;
  let sLo = loStr.length;
  let sHi = hiStr.length;
  while (sLo > p && sHi > p && loStr[sLo - 1] === hiStr[sHi - 1]) {
    sLo--;
    sHi--;
  }
  while (sLo < loStr.length && /[0-9.]/.test(loStr[sLo])) sLo++;
  while (sHi < hiStr.length && /[0-9.]/.test(hiStr[sHi])) sHi++;
  const segLo = loStr.slice(p, sLo);
  const segHi = hiStr.slice(p, sHi);
  if (segLo && segHi && /^[0-9.]+$/.test(segLo) && /^[0-9.]+$/.test(segHi)) {
    return `${loStr.slice(0, p)}${segLo}~${segHi}${loStr.slice(sLo)}`;
  }
  return `${hiStr} [${lo}~${hi}]`;
}

export function matchesRunewordBase(rw, base) {
  if (!rw || !base) return false;
  if (Array.isArray(rw.allowedBaseIds) && rw.allowedBaseIds.length > 0) {
    if (rw.allowedBaseIds.includes(base.id)) return true;
    if (rw.strictBaseIdsOnly) return false;
  }
  return Array.isArray(rw.allowedSubTypes) && rw.allowedSubTypes.includes(base.subType);
}


export function getDualClassTitle(pri, sec) {
  if (!pri || !sec || pri === sec) return (MASTERY_DEFS[pri]?.name || '异端先驱');
  return getDualClassTitleV4(pri, sec) || DUAL_CLASS_TITLES[`${pri}+${sec}`] || `${MASTERY_DEFS[pri]?.short || ''}·${MASTERY_DEFS[sec]?.short || ''}行者`;
}


export function getKeystoneInfo(pri, sec) {
  const base = KEYSTONE_MAP[`${pri}+${sec}`] || {
    name: `【${MASTERY_DEFS[pri]?.short || ''}·${MASTERY_DEFS[sec]?.short || ''}秘契】`,
    desc: `${getDualClassTitle(pri, sec)}（主${MASTERY_DEFS[pri]?.name || ''}[65%] · 辅${MASTERY_DEFS[sec]?.name || ''}[35%]）：跨系硬点协同生效（A+B ≠ B+A）`
  };
  return { ...base, dualTitle: getDualClassTitle(pri, sec) };
}



// =========================================================================
// v69 600小时（60天×10h/天）圣杯长线稀有度金字塔与核心构建装备分级权重
// =========================================================================
export const T0_MYTHIC_GRAIL_UNIQUE_IDS = new Set<string>([
  'uniq_tyrael',
  'uniq_griffon',
  'uniq_deaths_fathom',
  'uniq_deaths_web',
  'uniq_windforce',
  'uniq_coa',
  'uniq_azurewrath_sanctuary',
  'uniq_doom_repeater'
]);

export const T1_CORE_BUILD_UNIQUE_IDS = new Set<string>([
  'uniq_royal_grandeur',
  'uniq_soj',
  'uniq_maras',
  'uniq_arachnid',
  'uniq_shako',
  'uniq_hoz',
  'uniq_highlord',
  'uniq_titans_revenge',
  'uniq_chillstrife_blade',
  'uniq_venomlash_talon',
  'uniq_oathfire_greatsword',
  'uniq_ultos_stormmaul',
  'uniq_dagallon_purifier',
  'uniq_thornwall_bastion',
  'uniq_bloodsigil_codex',
  'uniq_inarius_band',
  'uniq_twin_dusk_ring'
]);

export const T1_CORE_SET_ITEM_IDS = new Set<string>([
  'set_tal_armor',
  'set_tal_amulet',
  'set_ik_armor',
  'set_gris_weapon',
  'set_gris_shield',
  'set_nat_claw',
  'set_trang_armor',
  'set_kulle_robe',
  'set_inf_blade',
  'set_warder_halberd',
  'set_purifier_xbow1',
  'set_cab_wand',
  'set_warlord_shield'
]);

export const T2_TACTICAL_UTILITY_UNIQUE_IDS = new Set<string>([
  'uniq_naj_tele_staff',
  'uniq_vipermagi',
  'uniq_guillaume',
  'uniq_dracul',
  'uniq_stormshield',
  'uniq_reapers',
  'uniq_gorerider',
  'uniq_wartraveler',
  'uniq_raven_frost',
  'uniq_bk_ring',
  'uniq_oculus'
]);

export function getUniqueGrailRarityTier(u: any): { tier: 'T0' | 'T1' | 'T2' | 'T3'; weight: number; gate: number; badge: string } {
  if (!u) return { tier: 'T3', weight: 0.44, gate: 0.52, badge: 'T3常规' };
  if (T0_MYTHIC_GRAIL_UNIQUE_IDS.has(u.id)) {
    return { tier: 'T0', weight: 0.065, gate: 0.15, badge: '★T0太古圣杯神物' };
  }
  if (T1_CORE_BUILD_UNIQUE_IDS.has(u.id)) {
    return { tier: 'T1', weight: 0.14, gate: 0.30, badge: '◆T1流派核心引擎' };
  }
  if (u.id === 'uniq_naj_tele_staff') {
    return { tier: 'T2', weight: 0.22, gate: 0.46, badge: '◇T2战略传送秘杖' };
  }
  if (T2_TACTICAL_UTILITY_UNIQUE_IDS.has(u.id) || (u.qlvl || 30) >= 68) {
    return { tier: 'T2', weight: 0.38, gate: 0.62, badge: '◇T2高阶菁英暗金' };
  }
  return { tier: 'T3', weight: 0.44, gate: 0.52, badge: 'T3传世暗金' };
}

export function getSetGrailRarityTier(si: any): { tier: 'T1' | 'T2'; weight: number; gate: number; badge: string } {
  if (si && T1_CORE_SET_ITEM_IDS.has(si.id)) {
    return { tier: 'T1', weight: 0.18, gate: 0.32, badge: '◆T1套装核心重器' };
  }
  return { tier: 'T2', weight: 0.68, gate: 0.78, badge: 'T2套装部件' };
}

export function rollWeightedUniqueFromPool(pool: any[], weightMultFn?: (u: any) => number) {
  if (!Array.isArray(pool) || pool.length === 0) return null;
  if (pool.length === 1) return pool[0];
  let sum = 0;
  const ws = pool.map(u => {
    const extMult = typeof weightMultFn === 'function' ? Math.max(0.01, weightMultFn(u)) : 1.0;
    const w = getUniqueGrailRarityTier(u).weight * extMult;
    sum += w;
    return w;
  });
  let r = Math.random() * sum;
  for (let i = 0; i < pool.length; i++) {
    if (r < ws[i]) return pool[i];
    r -= ws[i];
  }
  return pool[0];
}

export function rollWeightedSetFromPool(pool: any[], weightMultFn?: (s: any) => number) {
  if (!Array.isArray(pool) || pool.length === 0) return null;
  if (pool.length === 1) return pool[0];
  let sum = 0;
  const ws = pool.map(s => {
    const extMult = typeof weightMultFn === 'function' ? Math.max(0.01, weightMultFn(s)) : 1.0;
    const w = getSetGrailRarityTier(s).weight * extMult;
    sum += w;
    return w;
  });
  let r = Math.random() * sum;
  for (let i = 0; i < pool.length; i++) {
    if (r < ws[i]) return pool[i];
    r -= ws[i];
  }
  return pool[0];
}
