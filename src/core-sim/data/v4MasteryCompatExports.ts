/**
 * PerpetualDusk V4 / V4.6 · Pure V4-Derived Mastery Compatibility Exports
 * Derives all 8 classes, 21 primary routes, 21 secondary doctrines, 56 dual-class titles, and stage FX
 * strictly from `V4_STATIC_REGISTRY_BUNDLE` (`shellMasteryProjectionV4` & `campfireProfilesV4`).
 */

import {
  CAMPFIRE_8_PIONEER_PROFILES_V4,
  type LegacyUiMasteryKey,
} from '../v4/hostSession/campfireProfilesV4';
import {
  getDualClassTitleV4,
  listMasteryPluginsV2,
  resolveKeystoneForTagsV2,
} from '../v4/hostSession/shellMasteryProjectionV4';

export const ELEMENT_NAMES_CN: Record<string, string> = {
  phys: '⚔物理',
  fire: '🔥火焰',
  cold: '❄️冰冷',
  light: '⚡闪电',
  magic: '✦秘法',
  poison: '☣️毒素',
};

const CLASS_UI_THEME: Readonly<
  Record<
    LegacyUiMasteryKey,
    {
      readonly color: string;
      readonly gender: string;
      readonly genderSign: string;
      readonly elem: string;
      readonly shortRes: string;
      readonly fullRes: string;
      readonly sunderTag: string;
      readonly selfResKey: string;
      readonly fxA: readonly [string, string, string];
      readonly fxB: readonly [string, string, string];
      readonly fxC?: readonly [string, string, string];
    }
  >
> = {
  storm_sorcery: {
    color: 'text-sky-300', gender: '女', genderSign: '♀',
    elem: 'light', shortRes: '电', fullRes: '闪电', sunderTag: '破电免契石', selfResKey: 'lightning_resist',
    fxA: ['lightning', '#7dd3fc', '#e0f2fe'], fxB: ['arcane_helix', '#38bdf8', '#fb923c'],
  },
  necrotic_artifice: {
    color: 'text-lime-300', gender: '男', genderSign: '♂',
    elem: 'poison', shortRes: '毒', fullRes: '毒素', sunderTag: '破毒免契石', selfResKey: 'poison_resist',
    fxA: ['bonespear', '#bef264', '#ecfccb'], fxB: ['bonespear', '#84cc16', '#fca5a5'], fxC: ['arcane_singularity_furnace', '#c084fc', '#bef264'],
  },
  horadric_arcanist: {
    color: 'text-fuchsia-300', gender: '女', genderSign: '♀',
    elem: 'magic', shortRes: '魔', fullRes: '秘法', sunderTag: '破魔免契石', selfResKey: 'magic_resist',
    fxA: ['arcane_prism_beam', '#38bdf8', '#f0abfc'], fxB: ['arcane_singularity_furnace', '#f97316', '#fde047'],
  },
  zealot_penitent: {
    color: 'text-orange-300', gender: '男', genderSign: '♂',
    elem: 'phys', shortRes: '物', fullRes: '物理', sunderTag: '裂甲破免契石', selfResKey: 'damage_reduced_pct',
    fxA: ['cleave_arc', '#fb923c', '#fef08a'], fxB: ['cleave_arc', '#ef4444', '#fde047'], fxC: ['cleave_arc', '#f59e0b', '#fffbeb'],
  },
  holy_crusader: {
    color: 'text-yellow-300', gender: '女', genderSign: '♀',
    elem: 'magic', shortRes: '魔', fullRes: '秘法', sunderTag: '破魔免契石', selfResKey: 'magic_resist',
    fxA: ['holy_hammer', '#fde047', '#ffffff'], fxB: ['holy_zeal', '#f59e0b', '#fffbeb'], fxC: ['holy_hammer', '#fbbf24', '#fef08a'],
  },
  shadow_assassin: {
    color: 'text-teal-300', gender: '女', genderSign: '♀',
    elem: 'fire', shortRes: '火', fullRes: '火焰', sunderTag: '破火免契石', selfResKey: 'fire_resist',
    fxA: ['trap_sentry', '#2dd4bf', '#ccfbf1'], fxB: ['shadow_claw', '#f97316', '#5eead4'], fxC: ['shadow_claw', '#a855f7', '#86efac'],
  },
  valkyrie_ranger: {
    color: 'text-amber-300', gender: '女', genderSign: '♀',
    elem: 'phys', shortRes: '物', fullRes: '物理', sunderTag: '裂甲破免契石', selfResKey: 'damage_reduced_pct',
    fxA: ['pierce_volley', '#fbbf24', '#fef3c7'], fxB: ['lightning', '#facc15', '#e0f2fe'],
  },
  primal_druid: {
    color: 'text-emerald-300', gender: '男', genderSign: '♂',
    elem: 'phys', shortRes: '物', fullRes: '物理', sunderTag: '裂甲破免契石', selfResKey: 'damage_reduced_pct',
    fxA: ['primal_tornado', '#4ade80', '#dcfce7'], fxB: ['cleave_arc', '#22c55e', '#fef08a'], fxC: ['pierce_volley', '#86efac', '#fef9c3'],
  },
};

export const MASTERY_DEFS: Record<string, any> = {};
export const MASTERY_DAMAGE_PROFILES: Record<string, any> = {};
export const DUAL_CLASS_TITLES: Record<string, string> = {};
export const KEYSTONE_MAP: Record<string, any> = {};
export const SECONDARY_DOCTRINES: Record<string, any> = {};
export const MASTERY_SKILL_KITS: Record<string, any> = {};
export const MASTERY_DOCTRINES: Record<string, any> = {};
export const ROUTE_DAMAGE_GUIDE: Record<string, any> = {};
export const SEC_ROUTE_DAMAGE_GUIDE: Record<string, any> = {};
export const PRI_DOCTRINE_SYNERGY: Record<string, any> = {};
export const SEC_PASSIVE_SYNERGY: Record<string, any> = {};
export const PRI_ROUTE_ELEMENTS: Record<string, any> = {};
export const SEC_ROUTE_ELEMENTS: Record<string, any> = {};

const ALL_PLUGS = listMasteryPluginsV2();

for (const plug of ALL_PLUGS) {
  const mKey = plug.id as LegacyUiMasteryKey;
  const prof = CAMPFIRE_8_PIONEER_PROFILES_V4[mKey];
  const th = CLASS_UI_THEME[mKey];
  const docA = plug.doctrines.A;

  MASTERY_DEFS[mKey] = {
    name: plug.name,
    short: plug.shortName,
    gender: th.gender,
    genderSign: th.genderSign,
    orderTitle: prof.orderTitle,
    defaultHero: prof.defaultHeroName,
    color: th.color,
    priv: [prof.routeASummary, prof.routeBSummary, prof.routeCSummary].filter(Boolean).join(' ｜ '),
  };

  MASTERY_DAMAGE_PROFILES[mKey] = {
    elem: th.elem,
    shortRes: th.shortRes,
    fullRes: th.fullRes,
    sunderTag: th.sunderTag,
    selfResKey: th.selfResKey,
  };

  const buildSkillEntry = (slotView: any, roleZh: string) => ({
    id: slotView.id,
    name: slotView.name,
    role: roleZh,
    mana: slotView.manaCost ?? 6,
    cdTicks: slotView.cooldownTicks ?? 0,
    log: `施放【${slotView.name}】！`,
    gambit: `${slotView.name}（${slotView.summary}）`,
    effectFn: (rk: number) => `${slotView.summary} · 当前技能加成 +${(Math.max(0, rk) * 6).toFixed(0)}%`,
  });

  const makeKitForDoc = (docView: any, fxTuple: readonly [string, string, string]) => {
    const mCode = docView.masteryCodeV4;
    const isCaster = docView.slots.aoe.speedDriver === 'fcr' && mCode !== '6A';
    return {
      kitTitle: `${plug.name} · ${docView.name}`,
      archetypeTag: docView.awakeningLabel,
      fxStyle: fxTuple[0],
      fxColor: fxTuple[1],
      fxCore: fxTuple[2],
      isCaster,
      isMartial: !isCaster,
      isRangedBow: mCode === '7A',
      isTrapRanged: mCode === '6A',
      isShapeshift: mCode === '8B',
      isNaturePack: mCode === '2A' || mCode === '8C',
      isDualAoeRoute: mCode === '8A',
      skills: {
        curse_lr: buildSkillEntry(docView.slots.ward, '战术技 [T]'),
        static_field: buildSkillEntry(docView.slots.core, '建势/攒能 [P]'),
        chain_light: buildSkillEntry(docView.slots.aoe, '核心释放 [Q]'),
        light_bolt: buildSkillEntry(docView.slots.single, '终极形态 [U]'),
      },
      util0: buildSkillEntry(docView.slots.ward, '战术技 [T]'),
      util1: buildSkillEntry(docView.slots.core, '建势/攒能 [P]'),
      aoe: buildSkillEntry(docView.slots.aoe, '核心释放 [Q]'),
      single: buildSkillEntry(docView.slots.single, '终极形态 [U]'),
    };
  };

  MASTERY_SKILL_KITS[mKey] = makeKitForDoc(docA, th.fxA);
  MASTERY_DOCTRINES[mKey] = {};
  ROUTE_DAMAGE_GUIDE[mKey] = {};
  PRI_DOCTRINE_SYNERGY[mKey] = {};
  PRI_ROUTE_ELEMENTS[mKey] = {};

  for (const [code, dView] of Object.entries(plug.doctrines)) {
    const fx = code === 'C' ? (th.fxC ?? th.fxB) : code === 'B' ? th.fxB : th.fxA;
    const elems = Array.from(
      new Set([
        ...Object.keys(dView.slots.core.baseDamageWeights),
        ...Object.keys(dView.slots.aoe.baseDamageWeights),
      ]),
    );
    const elemLabel = elems.map((e) => ELEMENT_NAMES_CN[e] || e).join(' + ');
    MASTERY_DOCTRINES[mKey][code] = {
      title: `路线 ${code} · ${dView.name}`,
      shortTitle: dView.name,
      tag: dView.awakeningLabel,
      desc: `[6]建势【${dView.slots.core.name}】→ [7]释放【${dView.slots.aoe.name}】· [5]战术【${dView.slots.ward.name}】· [8]终极【${dView.slots.single.name}】`,
      overrideKit: makeKitForDoc(dView, fx),
    };
    ROUTE_DAMAGE_GUIDE[mKey][code] = {
      dmgTag: elemLabel,
      cls: 'border-amber-500/70 bg-amber-950/85 text-amber-200',
      pattern: `P:${dView.slots.core.baseKindV4} + Q:${dView.slots.aoe.baseKindV4}`,
      isDualAoe: dView.masteryCodeV4 === '8A',
      scaling: `${dView.weaponRule.labelCn} ｜ ${dView.branchesSummary}`,
    };
    PRI_DOCTRINE_SYNERGY[mKey][code] = [
      dView.synergy.mainSelfPerHardPt,
      dView.synergy.siblingMainPerHardPt,
      dView.synergy.mainSelfPerHardPt,
      dView.synergy.siblingMainPerHardPt,
      0.01,
      dView.name,
    ];
    PRI_ROUTE_ELEMENTS[mKey][code] = elems;
  }

  SECONDARY_DOCTRINES[mKey] = {};
  SEC_ROUTE_DAMAGE_GUIDE[mKey] = {};
  SEC_ROUTE_ELEMENTS[mKey] = {};
  for (const [sCode, sView] of Object.entries(plug.secDoctrines)) {
    const cEl = sView.conversionElement || 'magic';
    const cLabel = ELEMENT_NAMES_CN[cEl] || cEl;
    const nodes = sView.passiveNodes.map((nd) => ({
      id: nd.id,
      name: nd.name,
      desc: nd.desc,
      isActiveCross: false,
    }));
    const skills = [
      ...nodes,
      { id: sView.crossSkill.id, name: sView.crossSkill.name, desc: sView.nicheSummary, isActiveCross: true },
    ];
    SECONDARY_DOCTRINES[mKey][sCode] = {
      title: `副修路线 ${sCode} · ${sView.title}`,
      tag: sView.transmutationSummary || `转${cLabel}`,
      desc: sView.nicheSummary,
      manifestTitle: `【${sView.manifestation.title}】`,
      manifestDesc: sView.manifestation.summary,
      syn: [0.008, 0.006, sView.title],
      nodes,
      skills,
    };
    SEC_ROUTE_DAMAGE_GUIDE[mKey][sCode] = [
      `${cLabel} · ${sView.transmutationSummary}`,
      'border-teal-500/60 text-teal-200',
    ];
    SEC_ROUTE_ELEMENTS[mKey][sCode] = [cEl];
  }
  SEC_PASSIVE_SYNERGY[mKey] = [0.008, 0.006, `${plug.name}副修共鸣`];
}

for (const pri of ALL_PLUGS) {
  for (const sec of ALL_PLUGS) {
    if (pri.id === sec.id) continue;
    const key = `${pri.id}+${sec.id}`;
    const title = getDualClassTitleV4(pri.id, sec.id);
    const ks = resolveKeystoneForTagsV2(pri.id, sec.id, 'Barrage', 'Tempest', 6);
    DUAL_CLASS_TITLES[key] = title;
    KEYSTONE_MAP[key] = {
      name: `【${title}·有向契印】`,
      desc: ks.mechanicSummary || `${title}（主修${pri.name} · 副修${sec.name}）有向双职契印联动`,
    };
  }
}

export function getSecondaryDoctrineSpec(sec: string, secDoc = 'A'): any {
  const fam = SECONDARY_DOCTRINES[sec] || SECONDARY_DOCTRINES.storm_sorcery;
  return fam[secDoc] || fam.A;
}

export const SECONDARY_SUPPORT_SKILLS: Record<string, any> = Object.fromEntries(
  Object.entries(SECONDARY_DOCTRINES).map(([k, v]: [string, any]) => [k, v.A.nodes]),
);
