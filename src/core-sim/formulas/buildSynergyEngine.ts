/**
 * 65/35 Asymmetric Dual-Mastery Synergy, 4-Node Intra-Branch Hard-Point Synergy,
 * Same-Type Resonance vs Cross-Type Discord Breach & v61 Strict A/B Route Lock Engine.
 * 100% Zero-DOM Pure TypeScript.
 */
import {
  MASTERY_DEFS, MASTERY_SKILL_KITS, MASTERY_DOCTRINES, SECONDARY_DOCTRINES, KEYSTONE_MAP,
  ROUTE_DAMAGE_GUIDE, SEC_ROUTE_DAMAGE_GUIDE, PRI_DOCTRINE_SYNERGY,
  SEC_PASSIVE_SYNERGY, PRI_ROUTE_ELEMENTS, SEC_ROUTE_ELEMENTS, ELEMENT_NAMES_CN,
  getSecondaryDoctrineSpec, getKeystoneInfo
} from '../data';
import { Game } from '../state';
import { SoundFx, StageBridge, showToast, pushLog, renderAll, renderInventoryView, getUiHooks } from '../ports';
import { ChronicleRuntime } from '../combat/chronicleKernel';
import { Stage7Runtime } from '../combat/monsterEcology';
import { getHeroAggregatedStats, getEquippedConversionElem, syncLiveVitalsToAggregatedCaps, getActiveMasteryKit, buildDefaultGambitsForMastery, calcHeroLevelDamageScale, calcMasteryActionFrames, ensureSlotQuestRewards } from './statsAndPierce';

export function calcSecondaryCrossSkillProfile(secKey, secDoc, s3Rank, secTotal, heroStats = null, heroLvl = 85) {
  const s3 = Math.max(0, Math.min(12, Math.floor(s3Rank || 0)));
  const tot = Math.max(0, Math.min(24, Math.floor(secTotal || 0)));
  const doc = secDoc === 'B' ? 'B' : 'A';
  const active = s3 > 0 || tot >= 6;
  const awakenBonus = tot >= 6 ? 1 : 0;
  const manifestBonus = tot >= 18 ? 2 : 0;
  const effRank = active ? (s3 + awakenBonus + manifestBonus) : 0; // 单调递增：1 ~ 15 级
  const r = Math.max(1, effRank);

  const gearCdr = heroStats ? Math.max(0, (heroStats.cross_skill_cdr_pct || 0)) : Math.min(55, Math.round(s3 * 2.5));
  const cdrRatio = Math.min(0.55, gearCdr / 100);
  const periodTicks = Math.max(28, Math.round(76 * (1 - cdrRatio)));
  const cooldownSec = (periodTicks / 25).toFixed(2);
  const ksBonusFromS3 = Math.round(s3 * 1.2);

  const pScale = typeof calcHeroLevelDamageScale === 'function' ? calcHeroLevelDamageScale(heroLvl) : 1.0;
  const ksStat = heroStats ? (heroStats.keystone_synergy_pct || 0) : ksBonusFromS3;
  const ksMult = (1 + (ksStat + r * 4.5) / 100) * (tot >= 18 ? 1.12 : 1.0);
  const baseCross = Math.max(24, Math.round((250 + r * 36) * pScale * ksMult));

  // 16 个跨界技全量功能成长参数（回血% / 回蓝% / 推条% / 降抗帧 / 流血帧 / 目标数 / 倍率）
  let spec = { dmgMult: 1.0, slowFrac: 0, heroHealPct: 0, mercHealPct: 0, manaPct: 0, lrTicks: 0, owTicks: 0, targets: 0, cbProcPct: 0, summary: '' };
  if (secKey === 'storm_sorcery') {
    if (doc === 'B') {
      spec.dmgMult = 1.12 + r * 0.035;
      spec.slowFrac = Math.min(0.46, 0.24 + r * 0.014);
      spec.summary = `全场冰火伤 ${Math.round(baseCross * spec.dmgMult)} · 冰封推条 ${Math.round(spec.slowFrac * 100)}%`;
    } else {
      spec.dmgMult = 1.05 + r * 0.032;
      spec.slowFrac = Math.min(0.35, 0.16 + r * 0.012);
      spec.summary = `全场感电伤 ${Math.round(baseCross * spec.dmgMult)} · 麻痹推条 ${Math.round(spec.slowFrac * 100)}%`;
    }
  } else if (secKey === 'necrotic_artifice') {
    if (doc === 'A') {
      spec.dmgMult = 1.18 + r * 0.04;
      spec.heroHealPct = Math.min(13.5, +(5.5 + r * 0.48).toFixed(1));
      spec.summary = `全排纯魔骨刺 ${Math.round(baseCross * spec.dmgMult)} · 回血 ${spec.heroHealPct}%`;
    } else {
      spec.dmgMult = 1.14 + r * 0.038;
      spec.lrTicks = Math.round((4.0 + r * 0.36) * 25);
      spec.heroHealPct = Math.min(11.5, +(4.5 + r * 0.42).toFixed(1));
      spec.summary = `全场疫爆 ${Math.round(baseCross * spec.dmgMult)} · 降抗 ${(spec.lrTicks / 25).toFixed(1)}s · 回血 ${spec.heroHealPct}%`;
    }
  } else if (secKey === 'horadric_arcanist') {
    const arcMult = 1 + ((heroStats?.arcane_overclock_pct || 0) / 120);
    if (doc === 'B') {
      spec.dmgMult = (1.20 + r * 0.042) * arcMult;
      spec.slowFrac = Math.min(0.38, 0.18 + r * 0.012);
      spec.lrTicks = Math.round((3.0 + r * 0.28) * 25);
      spec.summary = `奇点坍缩 ${Math.round(baseCross * spec.dmgMult)} · 推条 ${Math.round(spec.slowFrac * 100)}% · 破抗 ${(spec.lrTicks / 25).toFixed(1)}s`;
    } else {
      spec.dmgMult = (1.02 + r * 0.03) * arcMult;
      spec.slowFrac = Math.min(0.44, 0.22 + r * 0.013);
      spec.manaPct = Math.min(19.0, +(8.0 + r * 0.68).toFixed(1));
      spec.summary = `星阵缓速推条 ${Math.round(spec.slowFrac * 100)}% · 回蓝 ${spec.manaPct}% · 奥伤 ${Math.round(baseCross * spec.dmgMult)}`;
    }
  } else if (secKey === 'zealot_penitent') {
    if (doc === 'A') {
      spec.dmgMult = 1.08 + r * 0.032;
      spec.slowFrac = Math.min(0.30, 0.14 + r * 0.01);
      spec.heroHealPct = Math.min(11.5, +(5.0 + r * 0.42).toFixed(1));
      spec.mercHealPct = Math.min(16.0, +(7.0 + r * 0.55).toFixed(1));
      spec.summary = `震退读条 ${Math.round(spec.slowFrac * 100)}% · 回血 主角${spec.heroHealPct}%/随从${spec.mercHealPct}%`;
    } else {
      spec.dmgMult = 1.24 + r * 0.048;
      spec.owTicks = Math.round((4.4 + r * 0.36) * 25);
      spec.summary = `全场裂甲重击 ${Math.round(baseCross * spec.dmgMult)} · 禁疗流血 ${(spec.owTicks / 25).toFixed(1)}s`;
    }
  } else if (secKey === 'holy_crusader') {
    if (doc === 'B') {
      spec.dmgMult = 1.45 + r * 0.058;
      spec.lrTicks = Math.round((3.6 + r * 0.36) * 25);
      spec.summary = `首领天雷 ${Math.round(baseCross * spec.dmgMult)} · 审判降抗 ${(spec.lrTicks / 25).toFixed(1)}s`;
    } else {
      spec.dmgMult = 1.34 + r * 0.048;
      spec.heroHealPct = Math.min(12.5, +(5.5 + r * 0.45).toFixed(1));
      spec.mercHealPct = Math.min(18.5, +(8.5 + r * 0.65).toFixed(1));
      spec.summary = `圣光裁决 ${Math.round(baseCross * spec.dmgMult)} · 治疗 主角${spec.heroHealPct}%/随从${spec.mercHealPct}%`;
    }
  } else if (secKey === 'shadow_assassin') {
    if (doc === 'B') {
      spec.dmgMult = 1.42 + r * 0.058;
      spec.owTicks = Math.round((4.8 + r * 0.36) * 25);
      spec.cbProcPct = Math.min(35, 10 + Math.round(r * 1.6));
      spec.summary = `龙爪瞬斩 ${Math.round(baseCross * spec.dmgMult)} · ${spec.cbProcPct}%碎骨 · 流血 ${(spec.owTicks / 25).toFixed(1)}s`;
    } else {
      spec.targets = Math.min(5, 2 + Math.floor(r / 4));
      spec.dmgMult = 1.26 + r * 0.042;
      spec.owTicks = Math.round((4.5 + r * 0.34) * 25);
      spec.summary = `连爆轰炸 ${spec.targets} 目标 × ${Math.round(baseCross * spec.dmgMult)} · 流血 ${(spec.owTicks / 25).toFixed(1)}s`;
    }
  } else if (secKey === 'valkyrie_ranger') {
    if (doc === 'B') {
      spec.dmgMult = 1.20 + r * 0.042;
      spec.lrTicks = Math.round((3.2 + r * 0.32) * 25);
      spec.summary = `全场裂变雷链 ${Math.round(baseCross * spec.dmgMult)} · 感电降抗 ${(spec.lrTicks / 25).toFixed(1)}s`;
    } else {
      const pierceFollow = r >= 8 ? 1.22 : 1.0;
      spec.dmgMult = (1.16 + r * 0.045) * pierceFollow;
      spec.summary = `全排穿云齐射 ${Math.round(baseCross * spec.dmgMult)}${r >= 8 ? ' (含二段折返追击)' : ''}`;
    }
  } else if (secKey === 'primal_druid') {
    if (doc === 'A') {
      spec.dmgMult = 1.12 + r * 0.035;
      spec.slowFrac = Math.min(0.34, 0.17 + r * 0.011);
      spec.heroHealPct = Math.min(11.5, +(5.0 + r * 0.42).toFixed(1));
      spec.summary = `极地冰暴 ${Math.round(baseCross * spec.dmgMult)} · 推条 ${Math.round(spec.slowFrac * 100)}% · 回血 ${spec.heroHealPct}%`;
    } else {
      spec.dmgMult = 1.36 + r * 0.052;
      spec.owTicks = Math.round((4.5 + r * 0.34) * 25);
      spec.heroHealPct = Math.min(11.5, +(5.0 + r * 0.42).toFixed(1));
      spec.summary = `狂狼重扑 ${Math.round(baseCross * spec.dmgMult)} · 禁疗 ${(spec.owTicks / 25).toFixed(1)}s · 回血 ${spec.heroHealPct}%`;
    }
  }

  return { active, s3, effRank, awakenBonus, manifestBonus, periodTicks, cooldownSec, ksBonusFromS3, baseCross, spec };
}

export function formatSecondaryPassiveLiveLine(secKey, secDoc, idx, rk) {
  if (rk <= 0) return '当前未投入（点击 +1 立即生效常驻被动）';
  const d = secDoc === 'B' ? 'B' : 'A';
  if (secKey === 'storm_sorcery') {
    if (d === 'A') return idx === 0 ? `当前生效: +${Math.round(rk * 2.0)}% FCR · +${Math.round(rk * 3.5)}% 回蓝` : idx === 1 ? `当前生效: +${rk * 10} 基础法力 · +${Math.round(rk * 2.2)}% 电抗` : `当前生效: -${Math.round(rk * 1.25)}% 敌元素抗穿透`;
    return idx === 0 ? `当前生效: +${Math.round(rk * 1.5)}% FCR · +${Math.round(rk * 1.5)}% IAS` : idx === 1 ? `当前生效: +${Math.round(rk * 2.0)}% 冰/火抗 · +${Math.round(rk * 0.75)}% 物免` : `当前生效: -${Math.round(rk * 1.15)}% 敌抗穿透 · +${Math.round(rk * 1.3)}% 暴击`;
  }
  if (secKey === 'necrotic_artifice') {
    if (d === 'A') return idx === 0 ? `当前生效: +${Math.round(rk * 4.5)}% 召唤构装统御` : idx === 1 ? `当前生效: +${Math.round(rk * 0.9)}% 物免 · +${Math.round(rk * 2.2)}% 毒抗` : `当前生效: -${Math.round(rk * 1.1)}% 敌抗穿透 · +${rk * 2}% 撕裂`;
    return idx === 0 ? `当前生效: +${rk * 3}% 构装统御 · +${Math.round(rk * 1.5)}% 跨界急速` : idx === 1 ? `当前生效: +${Math.round(rk * 2.5)}% 毒抗 · +${rk * 8} 基础生命` : `当前生效: -${Math.round(rk * 1.35)}% 敌抗穿透 · +${Math.round(rk * 2.4)}% 撕裂`;
  }
  if (secKey === 'horadric_arcanist') {
    if (d === 'A') return idx === 0 ? `当前生效: +${Math.round(rk * 1.6)}% FCR · +${Math.round(rk * 1.6)}% IAS` : idx === 1 ? `当前生效: +${Math.round(rk * 1.6)}% 全抗 · +${rk}% 基石谐振` : `当前生效: +${rk * 2}% 奥术超频`;
    return idx === 0 ? `当前生效: +${Math.round(rk * 1.8)}% FCR · +${rk}% 暴击` : idx === 1 ? `当前生效: +${Math.round(rk * 1.5)}% 全抗 · +${Math.round(rk * 1.1)}% 基石谐振` : `当前生效: +${Math.round(rk * 2.2)}% 超频 · -${Math.round(rk * 0.9)}% 敌抗穿透`;
  }
  if (secKey === 'zealot_penitent') {
    if (d === 'A') return idx === 0 ? `当前生效: +${Math.round(rk * 1.6)}% IAS · +${Math.floor(rk * 0.5)}% 吸血` : idx === 1 ? `当前生效: +${rk * 13} 基础生命 · +${rk * 5}% 防御` : `当前生效: +${rk}% 压碎(CB) · +${rk * 6}% MF`;
    return idx === 0 ? `当前生效: +${Math.round(rk * 2.1)}% IAS · +${Math.floor(rk * 0.55)}% 吸血` : idx === 1 ? `当前生效: +${rk * 9} 基础生命 · +${rk * 2}% 沸血狂怒` : `当前生效: +${Math.round(rk * 1.35)}% 压碎(CB) · +${rk * 2}% 撕裂`;
  }
  if (secKey === 'holy_crusader') {
    if (d === 'A') return idx === 0 ? `当前生效: +${rk * 5}% ED · +${Math.round(rk * 1.5)}% FCR` : idx === 1 ? `当前生效: +${rk * 2}% 全抗 · +${Math.floor(rk / 4)}% 最大抗上限` : `当前生效: 持盾额外 +${Math.round(rk * 1.6)}% 格挡率`;
    return idx === 0 ? `当前生效: +${Math.round(rk * 7.5)}% ED · +${Math.round(rk * 1.6)}% IAS` : idx === 1 ? `当前生效: +${Math.round(rk * 1.5)}% 全抗 · +${rk}% 压碎(CB)` : `当前生效: -${Math.round(rk * 1.15)}% 敌抗穿透 · +${rk}% 暴击`;
  }
  if (secKey === 'shadow_assassin') {
    if (d === 'A') return idx === 0 ? `当前生效: +${Math.round(rk * 1.4)}% FCR/IAS · +${Math.round(rk * 1.5)}% 高跑` : idx === 1 ? `当前生效: +${rk}% 物理减伤(物免)` : `当前生效: +${rk * 2}% 构装共鸣 · -${Math.round(rk * 0.9)}% 敌抗穿透`;
    return idx === 0 ? `当前生效: +${rk * 2}% IAS · +${rk * 2}% 高跑` : idx === 1 ? `当前生效: +${rk}% 物理减伤(物免)` : `当前生效: +${Math.round(rk * 1.45)}% 暴击 · +${Math.round(rk * 2.2)}% 撕裂`;
  }
  if (secKey === 'valkyrie_ranger') {
    if (d === 'A') return idx === 0 ? `当前生效: +${Math.round(rk * 1.8)}% IAS · +${Math.round(rk * 2.2)}% 穿刺` : idx === 1 ? `当前生效: 18%无硬直侧闪 · +${Math.round(rk * 1.2)}% 高跑` : `当前生效: +${Math.round(rk * 1.4)}% 暴击 · +${rk * 5}% ED`;
    return idx === 0 ? `当前生效: +${Math.round(rk * 1.6)}% IAS · +${Math.round(rk * 1.2)}% FCR · +${Math.round(rk * 1.8)}% 穿刺` : idx === 1 ? `当前生效: 18%无硬直侧闪 · +${rk * 2}% 电抗` : `当前生效: -${Math.round(rk * 1.15)}% 敌抗穿透 · +${Math.round(rk * 1.1)}% 暴击`;
  }
  if (d === 'A') return idx === 0 ? `当前生效: +${Math.round(rk * 1.6)}% FCR · +${Math.round(rk * 3.5)}% 召唤统御` : idx === 1 ? `当前生效: 橡木生命光环 · +${rk * 13} 基础生命` : `当前生效: +${Math.round(rk * 2.2)}% 冰/火抗 · +${Math.round(rk * 0.8)}% 物免`;
  return idx === 0 ? `当前生效: +${Math.round(rk * 4.5)}% 召唤统御 · +${Math.round(rk * 1.2)}% IAS` : idx === 1 ? `当前生效: 灵狼护主分摊 · +${rk * 11} 基础生命` : `当前生效: +${Math.round(rk * 1.2)}% 压碎(CB) · +${rk * 2}% 撕裂`;
}


export function buildDynamicDualMasteryGuide(pri, sec, doc = 'A', secDoc = 'A') {
  const docInfo = (MASTERY_DOCTRINES[pri] && MASTERY_DOCTRINES[pri][doc]) || MASTERY_DOCTRINES.storm_sorcery.A;
  const secDocSpec = getSecondaryDoctrineSpec(sec, secDoc);
  const secSkills = secDocSpec.skills;
  const crossSk = secSkills[3];
  const ks = KEYSTONE_MAP[`${pri}+${sec}`] || { name: '双专精基石', desc: '' };

  // 按 主专精×流派路线(A/B) 生成主核心武器/胸甲/专武底盘
  const coreBisByPriDoc = {
    'storm_sorcery:A': '主手【死亡深度(镶5/5刻面)】· 头盔【格里风之眼】· 胸甲【谜团】· 副手【精神统盾】',
    'storm_sorcery:B': '主手【脾气棒/橡树之心】· 头盔【时间撕裂者·奥术棱镜冠(原创)】· 胸甲【塔·拉夏漆甲/谜团】· 副手【星界超频(原创符语)】',
    'necrotic_artifice:A': '主手【寂静骨钟图腾杖】· 副手【拉斯玛的发条魔像魂炉(原创·自带狂热)】· 胸甲【构装神机(原创符语)/谜团】· 铁魔【吞噬眼光】',
    'necrotic_artifice:B': '主手【瘟疫(Plague)秘法杖】· 副手【万兽古树魂匣】· 头盔【双生破界(原创符语)】· 战靴【沙暴之旅】',
    'horadric_arcanist:A': '主手【次元碎片/橡树之心】· 副手【佐敦·库勒的以太星轨仪(原创)】· 头盔【时间撕裂者·奥术棱镜冠(原创)】· 胸甲【海蛇皮/荣耀之链】(恒温7帧星霜射线)',
    'horadric_arcanist:B': '主手【脾气棒(+火伤)】· 副手【星界超频(3孔星盘仪符语)】· 头盔【摇曳之焰/双生破界】· 胸甲【谜团】(蓄热80°+超新星核爆)',
    'zealot_penitent:A': '主副双持【5孔幻化悔恨 + 苦修血誓链刃/青色忿怒(或双持无形死亡呼吸巨神刃)】· 胸甲【刚毅】· 头盔【亚瑞特之容/吉永】· 战靴【蚀肉骑士】',
    'zealot_penitent:B': '主手【阿卡拉特的苦修血誓链刃(原创) / 血誓狂歌(原创符语)】· 胸甲【不朽先祖的沸血狂铠(原创)】· 手套【卓古拉之握/鲜血CB橙手】',
    'holy_crusader:A': '主手【橡树之心】· 副手【撒卡兰姆使者HoZ】· 胸甲【谜团】· 手套【法师之拳(满125FCR祝锤)】',
    'holy_crusader:B': '主手【撒卡兰姆的天罚审判锤(原创) / 悔恨】· 副手【流亡圣盾】· 手套【卓古拉之握】· 战靴【蚀肉骑士】',
    'shadow_assassin:A': '主手【瘟疫符文爪】· 胸甲【构装神机(原创符语)/谜团】· 头盔【格里风之眼】· 腰带【蜘蛛之网】',
    'shadow_assassin:B': '主副双爪【巴尔图克的凤凰炎雷爪 + 马赛克符文爪(双爪85%保球+十字双爪格挡)】· 胸甲【背信/刚毅】· 头盔【双生破界】· 手套【20IAS/10CB橙手】',
    'valkyrie_ranger:A': '主手【大院长信心 Faith / 风之力】· 副手【裂隙织命箭袋】· 胸甲【刚毅】· 腰带【雷泽之尾(100%穿刺)】',
    'valkyrie_ranger:B': '主手【泰坦的复仇·裂变雷霆标(原创)】· 副手【精神统盾/星界超频盾】· 头盔【格里风之眼】· 胸甲【谜团】',
    'primal_druid:A': '主手【橡树之心】· 头盔【乌鸦之王的太古兽灵冠(原创)】· 副手【万兽古树魂匣】· 胸甲【谜团】',
    'primal_druid:B': '主手【血誓狂歌(原创符语) / 死亡呼吸】· 头盔【乌鸦之王的太古兽灵冠(原创)】· 胸甲【不朽先祖的沸血狂铠(原创)】· 战靴【蚀肉骑士】'
  };

  // 按 副专精 (30%) 动态拼装跨界联动散件、随从契约与指环搭配！
  const secGearAddon = {
    storm_sorcery: '戒指【伊纳瑞斯的跨界共鸣圣戒(原创)+乔丹】· 随从【A2米山持无形无限撕裂元素抗】',
    necrotic_artifice: '戒指【伊纳瑞斯的跨界共鸣圣戒+婚戒】· 护符【召唤统御大板】· 随从【A5蛮卫破甲战嚎协同蚀骨魂爆】',
    horadric_arcanist: '项链【Lv.93手工2/20施法橙链】· 戒指【伊纳瑞斯的跨界共鸣圣戒+灰烬双生(拉满超频与跨界急速)】· 随从【A3铁狼军团附魔】',
    zealot_penitent: '项链【大君之怒】· 戒指【乌鸦之霜+鲜血双吸橙戒】· 随从【A2力量米山持死神丧钟放大压碎CB】',
    holy_crusader: '腰带【世界之石断片扣带(+5%最大抗)】· 戒指【乌鸦之霜+伊纳瑞斯圣戒(叠80%+抗性上限铁壁)】· 随从【A3铁狼寒冰圣铠】',
    shadow_assassin: '战靴【升阶蚀肉骑士(+30%FRW顺劈/风筝)】· 戒指【伊纳瑞斯圣戒+乌鸦之霜】· 随从【A1游侠内视破甲放大诡雷暴击】',
    valkyrie_ranger: '手套【安置手/鲜血20IAS橙手】· 戒指【灰烬双生+乌鸦之霜(叠加副修18%无硬直侧闪)】· 随从【A1游侠持信心狂热弓】',
    primal_druid: '副手II栏【5孔战争召唤CTA+精神盾(与副修橡木+15%生命双乘算叠血)】· 戒指【婚戒+伊纳瑞斯圣戒】· 随从【A5蛮卫先祖血誓】'
  };

  const mKit = MASTERY_SKILL_KITS[pri];
  const ovKit = (doc === 'B' && docInfo.overrideKit) ? docInfo.overrideKit : null;
  const util0Sk = (ovKit && ovKit.util0) ? ovKit.util0 : mKit.skills.curse_lr;
  const util1Sk = (ovKit && ovKit.util1) ? ovKit.util1 : mKit.skills.static_field;
  const aoeSk = ovKit ? ovKit.aoe : mKit.skills.chain_light;
  const sinSk = ovKit ? ovKit.single : mKit.skills.light_bolt;
  const isDualAoe = Boolean(ovKit ? ovKit.isDualAoeRoute : mKit.isDualAoeRoute);
  const aoeName = aoeSk.name;
  const sinName = sinSk.name;

  const secGambitStep = `⚡副系自动脉冲【${crossSk.name.replace('★跨界技：', '')}】`;
  const tailGambit = isDualAoe
    ? `#6 冷却就绪铺场【${sinName}】 → #7 全程范围倾泻【${aoeName}】`
    : `#6 敌≥2放【${aoeName}】 → #7 单体放【${sinName}】`;
  const gambitChain = `#1 濒危喝大紫 → #2 随从喂药 → #3 ${util0Sk.gambit} → #4 ${util1Sk.gambit} → #5 ${secGambitStep} → ${tailGambit}`;

  return {
    docInfo,
    secSkills,
    crossSk,
    ks,
    util0Sk,
    util1Sk,
    aoeSk,
    sinSk,
    isDualAoe,
    aoeName,
    sinName,
    secDocSpec,
    combinedPriv: `【主·${docInfo.title}】${docInfo.desc} ＋ 【${secDocSpec.title}】${secDocSpec.manifestTitle}：${secDocSpec.manifestDesc}`,
    dynamicBis: `${coreBisByPriDoc[`${pri}:${doc}`] || coreBisByPriDoc[`${pri}:A`]} · ${secGearAddon[sec] || secGearAddon.horadric_arcanist}`,
    dynamicGambit: gambitChain
  };
}

export const BuildSynergyCore: any = {
  syncUnspentBadges() {},
  openCampfireHall() { getUiHooks().openCampfireHall(); },
  renderCampfireSelectorUI() { getUiHooks().renderCampfireAndCharIfActive(); },
  renderCharacterSheetView() { getUiHooks().renderCampfireAndCharIfActive(); },
  campfirePri: 'storm_sorcery',
  campfireSec: 'horadric_arcanist',
  campfireRaf: null,
  campfireFrame: 0,
  campfireHitBoxes: [],
  codexTab: 'walkthrough',
  codexQuery: '',
  codexSelectedPri: 'storm_sorcery',
  codexSelectedSec: 'horadric_arcanist',
  codexSelectedDoc: '',
  codexSelectedSecDoc: '',

  SEC_NODE_CAP: 12,
  SEC_TOTAL_CAP: 24,
  SEC_TIER1_REQ: 6,
  SEC_TIER2_REQ: 18,

  ensureBuild(sl) {
    if (!sl) return { str: 0, dex: 0, vit: 0, ene: 0, doctrine: 'A', secDoctrine: 'A', priSkills: [0, 0, 0, 0, 0, 0], secSkills: [0, 0, 0, 0], respecTokens: 3 };
    if (!sl.charBuild) {
      const lvl = sl.level || 85;
      if (lvl <= 5) {
        sl.charBuild = { str: 0, dex: 0, vit: 0, ene: 0, doctrine: 'A', secDoctrine: 'A', priSkills: [0, 0, 0, 0, 0, 0], secSkills: [0, 0, 0, 0], respecTokens: 3 };
      } else {
        const totalSt = Math.max(0, (lvl - 1) * 5 + 5 - 25);
        const sStr = Math.min(95, Math.floor(totalSt * 0.24));
        const sDex = (sl.primaryMastery === 'valkyrie_ranger' || sl.primaryMastery === 'holy_crusader' || sl.primaryMastery === 'shadow_assassin')
          ? Math.min(70, Math.floor(totalSt * 0.18))
          : Math.min(35, Math.floor(totalSt * 0.08));
        const sEne = sl.primaryMastery === 'zealot_penitent' ? 0 : Math.min(35, Math.floor(totalSt * 0.08));
        const sVit = Math.max(0, totalSt - sStr - sDex - sEne);

        const totalSk = Math.max(0, (lvl - 1) + 1 - 4);
        const p2 = Math.min(20, Math.floor(totalSk * 0.28));
        const p3 = Math.min(20, Math.floor(totalSk * 0.26));
        const p0 = Math.min(12, Math.floor(totalSk * 0.10));
        const p1 = Math.min(12, Math.floor(totalSk * 0.10));
        const secPool = Math.min(24, Math.max(0, totalSk - p0 - p1 - p2 - p3));
        const sec0 = Math.min(12, Math.floor(secPool * 0.36));
        const sec1 = Math.min(12, Math.floor(secPool * 0.32));
        const sec3 = Math.min(12, Math.max(0, secPool - sec0 - sec1));
        sl.charBuild = {
          str: sStr, dex: sDex, vit: sVit, ene: sEne,
          doctrine: 'A',
          secDoctrine: 'A',
          priSkills: [p0, p1, p2, p3, 0, 0],
          secSkills: [sec0, sec1, 0, sec3],
          respecTokens: 3
        };
      }
    }
    // 热迁移旧存档至 v43 (6+4 结构 + secDoctrine + 单槽Lv.12/总池24点无损退点守恒)
    if (sl.charBuild.doctrine !== 'B') sl.charBuild.doctrine = 'A';
    if (sl.charBuild.secDoctrine !== 'B') sl.charBuild.secDoctrine = 'A';
    if (!Array.isArray(sl.charBuild.priSkills)) sl.charBuild.priSkills = [0, 0, 0, 0, 0, 0];
    if (!Array.isArray(sl.charBuild.secSkills)) sl.charBuild.secSkills = [0, 0, 0, 0];
    while (sl.charBuild.priSkills.length < 6) sl.charBuild.priSkills.push(0);
    while (sl.charBuild.secSkills.length < 4) sl.charBuild.secSkills.push(0);
    for (let i = 0; i < 6; i++) {
      const v = Number(sl.charBuild.priSkills[i]);
      sl.charBuild.priSkills[i] = Number.isFinite(v) ? Math.max(0, Math.min(20, Math.floor(v))) : 0;
    }
    // v61 路线互斥防误点无损退点保护：主专精处于路线 A 时严禁驻留路线 B 专属槽 [4,5] 点数（反之处于路线 B 时自动无损退回 [2,3] 点数至可用技能池；若退回后已投点归零则同步自动解除路线定契锁！）
    if (sl.charBuild.doctrine === 'B') {
      sl.charBuild.priSkills[2] = 0;
      sl.charBuild.priSkills[3] = 0;
    } else {
      sl.charBuild.priSkills[4] = 0;
      sl.charBuild.priSkills[5] = 0;
    }
    let secRunning = 0;
    for (let j = 0; j < 4; j++) {
      const rawV = Number(sl.charBuild.secSkills[j]);
      const clampedNode = Number.isFinite(rawV) ? Math.max(0, Math.min(12, Math.floor(rawV))) : 0;
      const allowed = Math.min(clampedNode, Math.max(0, 24 - secRunning));
      sl.charBuild.secSkills[j] = allowed;
      secRunning += allowed;
    }
    // 确保总已投技能点永不超过角色当前已获总技能点（超出部分无损回退以防负值可用点）
    const lvlNow = Math.max(1, sl.level || 1);
    const qrNow = typeof ensureSlotQuestRewards === 'function' ? ensureSlotQuestRewards(sl) : { bonusSkillPts: 0 };
    const maxEarned = (lvlNow - 1) + 1 + (qrNow.bonusSkillPts || 0);
    let curSpent = sl.charBuild.priSkills.reduce((a, x) => a + x, 0) + sl.charBuild.secSkills.reduce((a, x) => a + x, 0);
    if (curSpent > maxEarned) {
      let over = curSpent - maxEarned;
      for (let j = 3; j >= 0 && over > 0; j--) {
        const cut = Math.min(over, sl.charBuild.secSkills[j]);
        sl.charBuild.secSkills[j] -= cut;
        over -= cut;
      }
      for (let i = 5; i >= 0 && over > 0; i--) {
        const cut = Math.min(over, sl.charBuild.priSkills[i]);
        sl.charBuild.priSkills[i] -= cut;
        over -= cut;
      }
    }
    return sl.charBuild;
  },

  getPointPools(sl) {
    const b = this.ensureBuild(sl);
    const lvl = Math.max(1, sl?.level || 1);
    const totalStatEarned = (lvl - 1) * 5 + 5; // 含阿卡拉邪恶洞穴初始 +5 赐福
    const spentStat = (b.str || 0) + (b.dex || 0) + (b.vit || 0) + (b.ene || 0);
    const unspentStat = Math.max(0, totalStatEarned - spentStat);

    const qr = ensureSlotQuestRewards(sl);
    const totalSkillEarned = (lvl - 1) + 1 + (qr.bonusSkillPts || 0); // 含邪恶洞穴初始 +1 + 各难度 D5 拉达曼特首通技能古卷
    const spentSkill = (b.priSkills || []).reduce((a, x) => a + x, 0) + (b.secSkills || []).reduce((a, x) => a + x, 0);
    const unspentSkill = Math.max(0, totalSkillEarned - spentSkill);
    return { totalStatEarned, spentStat, unspentStat, totalSkillEarned, spentSkill, unspentSkill };
  },


  // v57：八大主专精 × A/B 双流派伤害属性构成（物理 / 元素 / 纯魔法 / 混伤）、双范围轮转标记与配装吃词缀指南
  ROUTE_DAMAGE_GUIDE: {
    storm_sorcery: {
      A: { dmgTag: '⚡ 纯闪电魔法', cls: 'border-sky-500/70 bg-sky-950/85 text-sky-200', pattern: '范围 + 单体穿刺', isDualAoe: false,
           scaling: '吃：+技能等级 · FCR施法档(117/194%) · -%敌电抗/信念/降抗 · ★元素超载(×1.38) ｜ 不吃武器白字/ED' },
      B: { dmgTag: '❄️🔥 冰+火双系元素', cls: 'border-cyan-400/75 bg-indigo-950/85 text-cyan-200', pattern: '★双范围法术轮转', isDualAoe: true,
           scaling: '吃：+技能等级 · FCR施法档(63/105%) · -%敌冰/火抗 · ★元素超载(×1.38) ｜ 冰封球控场+3.4s九天陨石火海互补破单系免疫' }
    },
    necrotic_artifice: {
      A: { dmgTag: '✦ 纯魔法 + ⚔铁魔物理', cls: 'border-slate-400/75 bg-slate-900/90 text-slate-100', pattern: '范围贯射 + 单体追猎', isDualAoe: false,
           scaling: '吃：+技能等级 · FCR施法档 · 构装共鸣/统御 · ★元素超载(×1.38) ｜ 白骨纯魔极少天敌免疫，额外附尸爆混伤' },
      B: { dmgTag: '☣🔥 剧毒 + 尸爆物火混伤', cls: 'border-lime-500/75 bg-lime-950/85 text-lime-200', pattern: '★双范围瘟疫轮转', isDualAoe: true,
           scaling: '吃：+技能等级 · FCR施法档 · -%敌毒/全抗(降低抵抗) · 构装共鸣 · ★元素超载 ｜ 3.8s秽血骨牢阵自动产尸供剧毒新星连爆' }
    },
    horadric_arcanist: {
      A: { dmgTag: '✦❄️ 纯魔法 + 星霜棱镜射线', cls: 'border-sky-400/75 bg-indigo-950/85 text-sky-200', pattern: '恒温-2帧奔流 + 叠层融王射线', isDualAoe: false,
           scaling: '吃：+技能等级 · FCR施法档(恒温[58..88]常驻直减2帧至7帧!) · 奥术超频% · -%敌魔/冰抗 · ★元素超载 ｜ 破界射线连射首领最高+70%' },
      B: { dmgTag: '🔥⚔ 熔炉烈焰 + 引力物理碾压', cls: 'border-orange-400/80 bg-rose-950/85 text-amber-200', pattern: '★双范围聚怪蓄热 → 超新星核爆', isDualAoe: true,
           scaling: '吃：+技能等级 · FCR施法档 · 奥术超频% · -%敌火/物抗 · ★元素超载 ｜ 黑洞+坍缩阵猛灌80°+炉温引爆【超新星奇点熔毁】附压碎%HP与熔火盾' }
    },
    zealot_penitent: {
      A: { dmgTag: '⚔ 纯物理双持近战 (断头附纯魔)', cls: 'border-amber-500/75 bg-stone-900/95 text-amber-200', pattern: '双持旋风 + 狂乱双刃', isDualAoe: false,
           scaling: '吃：★双持单手剑/连枷/巨神之刃(副手55%白字合击+20%双持攻速+双刃招架) · 悔恨平伤 · +%ED · IAS · 压碎(CB)/吸血 ｜ 【断头处决】纯魔破物免' },
      B: { dmgTag: '⚔✦ 物理 + 纯魔法混伤', cls: 'border-rose-500/80 bg-rose-950/85 text-rose-200', pattern: '范围裂斩 + 单体狂暴', isDualAoe: false,
           scaling: '吃：双手高白字武器 · +%ED · IAS攻速 · 沸血狂怒(低血高倍) · 压碎(CB)/暴击 · 吸血 ｜ 自带纯魔转化无视物理免疫' }
    },
    holy_crusader: {
      A: { dmgTag: '✦⚡ 神圣纯魔法 + 天雷', cls: 'border-yellow-400/75 bg-amber-950/85 text-yellow-100', pattern: '范围祝锤 + 远程天雷溅射', isDualAoe: false,
           scaling: '吃：+技能等级 · 75/125%FCR施法档 · -%敌抗(自带信念光环) · ★元素超载(×1.38) ｜ 中场纯魔力场不吃武器白字' },
      B: { dmgTag: '⚔✦ 物理 + 圣光纯魔混伤', cls: 'border-orange-400/80 bg-amber-950/90 text-orange-200', pattern: '范围热诚 + 必中盾击处决', isDualAoe: false,
           scaling: '吃：武器白字/悔恨平伤 · +%ED · IAS攻速 · 压碎(CB，盾击额外+20%) · 偷取生命 ｜ 100%必中无视怪物防御闪避' }
    },
    shadow_assassin: {
      A: { dmgTag: '⚡🔥 雷火机关 + 尸爆混伤', cls: 'border-teal-400/75 bg-teal-950/85 text-teal-200', pattern: '5塔独立雷射 + 范围飞镖/簇炸', isDualAoe: false,
           scaling: '吃：+技能等级 · 召唤构装统御% · 武学构装共鸣% · IAS/FCR融合档 · -%敌电火抗 ｜ 后排哨卫独立输出本体零反伤' },
      B: { dmgTag: '🔥⚡⚔ 炎雷三系 + 双爪武学混伤', cls: 'border-orange-500/80 bg-orange-950/85 text-amber-200', pattern: '双爪凤凰风暴 + 五连龙爪终结', isDualAoe: false,
           scaling: '吃：★双持刺客爪(副爪55%白字合击+16%攻速+44%~60%十字双爪格挡) · +%ED · IAS · +技能 · 武学共鸣% · 压碎(CB)/吸血 · ★双马赛克无相保球' }
    },
    valkyrie_ranger: {
      A: { dmgTag: '⚔ 纯物理穿刺 (箭雨附冰火)', cls: 'border-amber-400/75 bg-stone-900/90 text-amber-100', pattern: '扇面满穿齐射 + 导引穿心箭', isDualAoe: false,
           scaling: '吃：弓弩高白字 · +%ED · IAS攻速 · 穿刺率% · 致命双倍暴击 · 压碎(CB)/吸血 · 衰老破物抗（不吃★元素超载）' },
      B: { dmgTag: '⚡⚔ 裂变闪电 + 物理投掷混伤', cls: 'border-yellow-400/80 bg-sky-950/85 text-yellow-200', pattern: '范围裂变雷标 + 四重充能雷矛', isDualAoe: false,
           scaling: '吃：+技能等级 · IAS攻速 · -%敌电抗/信念 · 穿刺率%(成倍裂变电弧) · 标枪白字+%ED' }
    },
    primal_druid: {
      A: { dmgTag: '❄️🔥⚔ 极地寒风 + 熔岩火物混伤', cls: 'border-emerald-400/75 bg-emerald-950/85 text-emerald-100', pattern: '★双范围风火轮转', isDualAoe: true,
           scaling: '吃：+技能等级 · FCR施法档(68/99%) · -%敌冰/火/物抗 · 召唤兽群统御% · ★元素超载(×1.38) ｜ 3.6s火山地裂+高频龙卷风群' },
      B: { dmgTag: '⚔❄️ 野性物理 + 极寒撕裂混伤', cls: 'border-amber-500/80 bg-emerald-950/90 text-amber-200', pattern: '范围狂狼顺劈 + 熊神碎颅重击', isDualAoe: false,
           scaling: '吃：双手重槌/长柄高白字 · +%ED · IAS攻速 · 压碎(CB)/沸血狂怒 · 高额吸血 · 召唤兽群统御%' }
    }
  },

  SEC_ROUTE_DAMAGE_GUIDE: {
    storm_sorcery:     { A: ['⚡ 闪电魔法 · 全场感电雷环', 'border-sky-500/60 text-sky-200'], B: ['❄️🔥 冰火混伤 · 全场霜环冰缓', 'border-cyan-400/60 text-cyan-200'] },
    necrotic_artifice: { A: ['✦ 纯魔法骨刺 + ⚔双骨卫物理', 'border-slate-400/60 text-slate-200'], B: ['☣ 剧毒降抗魂爆 + 💥自动尸爆混伤', 'border-lime-500/60 text-lime-200'] },
    horadric_arcanist: { A: ['✦ 纯魔星阵缓速 + 回蓝飞弹', 'border-purple-400/60 text-purple-200'], B: ['✦🔥 奥火纯魔黑洞 + 破抗坍缩', 'border-fuchsia-400/60 text-fuchsia-200'] },
    zealot_penitent:   { A: ['🛡⚔ 物理震退战吼 + 战旗厚血挖尸', 'border-amber-500/60 text-amber-200'], B: ['⚔ 物理裂甲禁疗吼 + 先祖灵压碎', 'border-rose-400/60 text-rose-200'] },
    holy_crusader:     { A: ['✦💚 神圣纯魔裁决 + 双疗守护锤', 'border-yellow-400/60 text-yellow-200'], B: ['⚡✦ 神圣天雷破抗枪 + 狂热攻速ED阵', 'border-orange-400/60 text-orange-200'] },
    shadow_assassin:   { A: ['🔥⚡ 火雷诡雷连爆 + 双雷塔协射', 'border-teal-400/60 text-teal-200'], B: ['⚔🩸 物理龙爪碎骨流血 + 暗影分身', 'border-orange-400/60 text-amber-200'] },
    valkyrie_ranger:   { A: ['⚔ 物理穿云齐射 + 金翼女武神CB', 'border-amber-400/60 text-amber-200'], B: ['⚡ 闪电裂变雷标 + 内视破抗雷矢', 'border-sky-400/60 text-yellow-200'] },
    primal_druid:      { A: ['❄️💚 极寒冰暴回血 + 20%橡木飓风环', 'border-cyan-400/60 text-emerald-200'], B: ['⚔🩸 双狂狼物理压碎扑杀 + 24%护主', 'border-amber-500/60 text-amber-200'] }
  },

  getPrimarySkillDamageBadge(masteryKey, nodeIdx, curDoc = 'A') {
    const table = {
      storm_sorcery: [
        ['⚡ 闪电护盾+落雷削抗', 'text-sky-300 border-sky-700/60 bg-sky-950/70'],
        ['⚡ 闪电百分比削血 · 全场范围', 'text-sky-200 border-sky-500/60 bg-sky-950/80'],
        ['⚡ 纯闪电魔法 · 多段范围', 'text-sky-200 border-sky-500/70 bg-sky-950/85'],
        ['⚡ 纯闪电魔法 · 单体高穿', 'text-sky-200 border-sky-600/70 bg-sky-950/85'],
        ['❄️ 极寒魔法 · 高频范围弹幕', 'text-cyan-200 border-cyan-500/70 bg-cyan-950/85'],
        ['🔥 烈焰魔法 · 3.4s周期范围火海', 'text-orange-200 border-orange-500/70 bg-orange-950/85']
      ],
      necrotic_artifice: [
        ['💀 全抗剥离+物理破甲双咒 · 全场', 'text-stone-200 border-stone-500/60 bg-stone-900/90'],
        ['☣ 剧毒持续DoT+白骨盾 · 全场范围', 'text-lime-200 border-lime-600/70 bg-lime-950/80'],
        ['✦💥 纯魔贯穿+尸爆混伤 · 范围', 'text-slate-100 border-slate-400/70 bg-slate-900/90'],
        ['✦⚔ 纯魔法追猎+号令铁魔 · 单体', 'text-slate-200 border-slate-500/70 bg-slate-900/90'],
        ['☣💥 剧毒魔法+主动尸爆 · 高频范围', 'text-lime-200 border-lime-500/70 bg-lime-950/85'],
        ['☣✦ 毒魔混伤+产尸禁疗 · 3.8s周期范围', 'text-emerald-200 border-emerald-500/70 bg-emerald-950/85']
      ],
      horadric_arcanist: [
        curDoc === 'B'
          ? ['🛡🌌 视界吸收盾+聚怪碎甲+灌22热', 'text-amber-200 border-orange-500/70 bg-rose-950/80']
          : ['⏳❄️ 时空缓速32%+锁68°恒温减2帧', 'text-sky-200 border-sky-500/65 bg-indigo-950/85'],
        curDoc === 'B'
          ? ['🔥⚔ 超新星火物核爆+压碎%HP+熔火盾', 'text-amber-100 border-orange-400/80 bg-rose-950/90']
          : ['✦❄️ 微泄20热稳态必暴贯通激光 · 全排', 'text-sky-100 border-cyan-400/75 bg-indigo-950/85'],
        ['✦❄️ 纯魔+星霜双螺旋 · 恒温高频范围', 'text-sky-200 border-sky-400/75 bg-indigo-950/85'],
        ['✦❄️ 纯魔聚焦激光 · 连射叠乘+70%融王', 'text-cyan-100 border-sky-400/75 bg-slate-900/90'],
        ['🔥🌌 引力黑洞聚怪拉条 · 急充+18炉温', 'text-orange-200 border-orange-500/75 bg-rose-950/85'],
        ['🔥⚔ 烈焰+引力物理取低抗 · 3.4s日冕熔炉', 'text-amber-200 border-amber-500/75 bg-orange-950/85']
      ],
      zealot_penitent: [
        ['🛡 0蓝战吼护盾+削敌物抗 · 全场', 'text-amber-200 border-amber-600/60 bg-stone-900/90'],
        ['✦🩸 纯魔法破物免+CB流血 · 单体处决', 'text-fuchsia-200 border-orange-500/70 bg-orange-950/85'],
        ['⚔ 纯物理近战(吃武器ED) · 范围旋风', 'text-amber-200 border-amber-500/70 bg-stone-900/95'],
        ['⚔ 纯物理近战(吃武器ED) · 单体双刃', 'text-amber-200 border-amber-600/70 bg-stone-900/95'],
        ['⚔✦ 物理+纯魔混伤(吃武器) · 范围裂斩', 'text-rose-200 border-rose-500/75 bg-rose-950/85'],
        ['⚔✦ 物理+纯魔破物免(吃武器) · 单体重劈', 'text-rose-200 border-rose-500/75 bg-rose-950/85']
      ],
      holy_crusader: [
        ['🛡⚡ 满格挡圣盾+信念破抗光环', 'text-yellow-200 border-yellow-500/60 bg-amber-950/80'],
        ['✦💚 神圣纯魔地面火+群疗 · 全场范围', 'text-yellow-100 border-emerald-500/60 bg-emerald-950/75'],
        ['✦ 神圣纯魔法 · 中场螺旋范围', 'text-yellow-100 border-yellow-400/70 bg-amber-950/85'],
        ['⚡✦ 神圣闪电+纯魔溅射 · 远程点杀', 'text-sky-200 border-yellow-400/70 bg-sky-950/85'],
        ['⚔✦ 物理+圣光混伤(吃武器) · 范围连斩', 'text-orange-200 border-orange-500/75 bg-amber-950/90'],
        ['⚔✦ 必中物理+圣光(吃武器) · 单体盾击', 'text-orange-200 border-amber-400/80 bg-amber-950/90']
      ],
      shadow_assassin: [
        curDoc === 'B'
          ? ['🛡 暗影吸收盾+净化减伤+凝球', 'text-teal-200 border-teal-500/60 bg-teal-950/80']
          : ['⚡💥 独立召唤雷射+尸爆混伤 · 5塔范围', 'text-teal-200 border-teal-500/70 bg-teal-950/85'],
        curDoc === 'B'
          ? ['⚔🔥⚡ 物理+炎雷压碎五连踢 · 近战终结', 'text-amber-200 border-orange-500/75 bg-orange-950/85']
          : ['🔥⚡ 火焰簇弹+五塔超载齐射 · 全场范围', 'text-orange-200 border-teal-400/70 bg-orange-950/85'],
        ['⚔⚡ 机关飞镖+雷电混伤 · 范围贯穿', 'text-teal-200 border-teal-500/70 bg-teal-950/85'],
        ['⚡ 纯闪电陷阱 · 远程锁定+溅射', 'text-sky-200 border-teal-500/70 bg-sky-950/85'],
        ['🔥⚡⚔ 炎雷+武学物理混伤(吃双爪) · 范围', 'text-orange-200 border-orange-500/75 bg-orange-950/85'],
        ['⚔🔥 物理+炎雷双吸(吃双爪) · 单体连击', 'text-amber-200 border-orange-500/75 bg-stone-900/95']
      ],
      valkyrie_ranger: [
        curDoc === 'B'
          ? ['🎯⚡ 感电暴击死穴+全抗剥离 · 全场', 'text-yellow-200 border-sky-400/70 bg-sky-950/85']
          : ['🎯 暴击易伤+全抗剥离印记 · 全场', 'text-amber-200 border-amber-500/60 bg-stone-900/90'],
        curDoc === 'B'
          ? ['⚡ 雷云天罚电网+麻痹减速 · 全场范围', 'text-sky-200 border-yellow-400/75 bg-sky-950/85']
          : ['❄️🔥 霜火持续弹幕区(吃弓伤) · 全场范围', 'text-cyan-200 border-amber-500/70 bg-sky-950/80'],
        ['⚔ 纯物理穿刺(吃弓弩ED) · 扇面范围', 'text-amber-100 border-amber-400/75 bg-stone-900/95'],
        ['⚔ 纯物理必中暴击(吃弓弩ED) · 单体贯穿', 'text-yellow-200 border-amber-500/75 bg-stone-900/95'],
        ['⚡⚔ 裂变闪电+物理标枪 · 群体范围', 'text-yellow-200 border-sky-400/75 bg-sky-950/85'],
        ['⚡ 充能四重雷矛魔法 · 单体秒王', 'text-sky-200 border-yellow-400/75 bg-sky-950/90']
      ],
      primal_druid: [
        curDoc === 'B'
          ? ['⚔🛡 野性厚皮盾+破甲吸血Buff', 'text-amber-200 border-amber-600/70 bg-stone-900/90']
          : ['❄️🛡 极寒吸收护盾+冻伤减抗', 'text-cyan-200 border-emerald-500/60 bg-emerald-950/80'],
        ['⚔🩸 召唤兽群物理齐扑+大流血 · 全场范围', 'text-emerald-200 border-emerald-500/70 bg-emerald-950/85'],
        ['❄️ 极地寒风魔法 · 高频范围主攻', 'text-cyan-200 border-emerald-400/75 bg-emerald-950/85'],
        ['🔥⚔ 熔岩火+物理取低抗 · 3.6s周期范围地火', 'text-orange-200 border-orange-500/75 bg-orange-950/85'],
        ['⚔❄️ 野性物理+寒霜(吃双手武器) · 范围顺劈', 'text-amber-200 border-emerald-500/75 bg-stone-900/95'],
        ['⚔ 野性物理高压碎(吃双手武器) · 单体碎颅', 'text-amber-200 border-amber-500/75 bg-stone-900/95']
      ]
    };
    const rows = table[masteryKey] || table.storm_sorcery;
    return rows[Math.max(0, Math.min(rows.length - 1, nodeIdx))];
  },

  // 8主专精 × A/B双流派 非对称协同成长斜率表: [群攻每级%, 单体对群互协%, 单体每级%, 群攻对单互协%, 跨分支每级%, 协同特征标签]
  PRI_DOCTRINE_SYNERGY: {
    storm_sorcery:     { A: [0.039, 0.022, 0.042, 0.021, 0.009, '纯电高频陡峭互协'], B: [0.036, 0.015, 0.037, 0.016, 0.010, '冰火双修均衡覆盖'] },
    necrotic_artifice: { A: [0.030, 0.018, 0.044, 0.021, 0.008, '白骨噬魂单点高穿'], B: [0.044, 0.021, 0.027, 0.012, 0.009, '剧毒尸爆广域清屏'] },
    horadric_arcanist: { A: [0.034, 0.016, 0.043, 0.020, 0.009, '恒温极速射线融王'], B: [0.043, 0.020, 0.044, 0.020, 0.010, '奇点蓄热日冕核爆'] },
    zealot_penitent:   { A: [0.038, 0.016, 0.033, 0.014, 0.008, '双刃旋风多段顺劈'], B: [0.027, 0.013, 0.048, 0.023, 0.009, '舍身狂暴极道处决'] },
    holy_crusader:     { A: [0.043, 0.021, 0.031, 0.015, 0.008, '螺旋祝锤力场清场'], B: [0.031, 0.014, 0.046, 0.021, 0.008, '必中盾击弑神特化'] },
    shadow_assassin:   { A: [0.042, 0.020, 0.030, 0.014, 0.008, '五塔齐射阵地火力'], B: [0.033, 0.015, 0.047, 0.022, 0.009, '凤凰双爪五连终结'] },
    valkyrie_ranger:   { A: [0.040, 0.017, 0.033, 0.015, 0.008, '满穿排箭扇面覆盖'], B: [0.039, 0.019, 0.047, 0.022, 0.009, '裂变雷标+四重雷矛'] },
    primal_druid:      { A: [0.037, 0.018, 0.033, 0.015, 0.008, '极地风火持续席卷'], B: [0.033, 0.015, 0.043, 0.020, 0.008, '狼熊狂怒撕裂碎颅'] }
  },
  // 8副专精跨界被动对主攻的差异化协同增幅: [对群每点%, 对单每点%, 副修倾向]
  SEC_PASSIVE_SYNERGY: {
    storm_sorcery:     [0.0060, 0.0045, '感电破抗偏群'],
    necrotic_artifice: [0.0050, 0.0055, '蚀骨破甲均衡'],
    horadric_arcanist: [0.0065, 0.0060, '奥术超频全能'],
    zealot_penitent:   [0.0035, 0.0085, '沸血狂怒偏单'],
    holy_crusader:     [0.0040, 0.0038, '圣盾攻守稳健'],
    shadow_assassin:   [0.0052, 0.0072, '武学致命偏单'],
    valkyrie_ranger:   [0.0068, 0.0058, '穿刺暴击双优'],
    primal_druid:      [0.0038, 0.0052, '兽灵压碎厚血']
  },
  // v60：主专精 16 条路线与副专精 16 套支援倾向的伤害系别矩阵（用于严格判定【★同系元素/物理共鸣】与【❖异系破壁互补】对称平衡！）
  PRI_ROUTE_ELEMENTS: {
    storm_sorcery:     { A: ['light'],              B: ['cold', 'fire'] },
    necrotic_artifice: { A: ['magic', 'phys'],      B: ['poison', 'fire'] },
    horadric_arcanist: { A: ['magic', 'cold'],      B: ['fire', 'phys'] },
    zealot_penitent:   { A: ['phys'],               B: ['phys', 'magic'] },
    holy_crusader:     { A: ['magic', 'light'],     B: ['phys', 'magic'] },
    shadow_assassin:   { A: ['light', 'fire'],      B: ['fire', 'light', 'phys'] },
    valkyrie_ranger:   { A: ['phys'],               B: ['light', 'phys'] },
    primal_druid:      { A: ['cold', 'fire', 'phys'], B: ['phys', 'cold'] }
  },
  SEC_ROUTE_ELEMENTS: {
    storm_sorcery:     { A: ['light'],              B: ['cold', 'fire'] },
    necrotic_artifice: { A: ['magic', 'phys'],      B: ['poison', 'fire'] },
    horadric_arcanist: { A: ['magic'],              B: ['magic', 'fire'] },
    zealot_penitent:   { A: ['phys'],               B: ['phys'] },
    holy_crusader:     { A: ['magic'],              B: ['light', 'phys'] },
    shadow_assassin:   { A: ['fire', 'light'],      B: ['phys'] },
    valkyrie_ranger:   { A: ['phys'],               B: ['light'] },
    primal_druid:      { A: ['cold'],               B: ['phys'] }
  },
  ELEMENT_NAMES_CN: {
    phys: '⚔物理',
    fire: '🔥火焰',
    cold: '❄️冰冷',
    light: '⚡闪电',
    magic: '✦纯魔法',
    poison: '☣剧毒'
  },

  getDualMasteryResonanceProfile(pri, sec, doc = 'A', secDoc = 'A', secTotal = 0) {
    const dA = doc === 'B' ? 'B' : 'A';
    const dS = secDoc === 'B' ? 'B' : 'A';
    const pts = Math.max(0, Math.min(24, Math.floor(secTotal || 0)));
    const basePriElems = ((this.PRI_ROUTE_ELEMENTS[pri] || this.PRI_ROUTE_ELEMENTS.storm_sorcery)[dA]) || ['light'];
    const activeSlHere = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
    const isInspectingLiveSlot = Boolean(activeSlHere && activeSlHere.primaryMastery === pri);
    const liveConv = isInspectingLiveSlot && typeof getEquippedConversionElem === 'function' ? getEquippedConversionElem() : null;
    const isConvertiblePri = pri === 'zealot_penitent' || pri === 'shadow_assassin' || pri === 'holy_crusader' || pri === 'valkyrie_ranger' || (pri === 'primal_druid' && dA === 'B');
    const priElems = (liveConv && isConvertiblePri) ? [liveConv] : basePriElems;
    const secElems = ((this.SEC_ROUTE_ELEMENTS[sec] || this.SEC_ROUTE_ELEMENTS.horadric_arcanist)[dS]) || ['magic'];
    const sharedElems = priElems.filter(e => secElems.includes(e));
    const isSameType = sharedElems.length > 0;
    const primarySecElem = secElems[0] || 'magic';
    const elemToLabel = (arr) => arr.map(e => this.ELEMENT_NAMES_CN[e] || e).join('/');

    if (isSameType) {
      const isPurePhysMatch = sharedElems.length === 1 && sharedElems[0] === 'phys';
      const skillMult = 1 + pts * 0.0075; // 满24点 +18.0% 独立本系技能倍率
      const pierceBonus = isPurePhysMatch ? 0 : Math.round(pts * 0.5); // 满24点 -12% 本系敌抗穿透
      const cbBonus = isPurePhysMatch ? Math.round(pts * 0.5) : 0;     // 物理同系满24点 +12% 压碎CB
      const edBonus = isPurePhysMatch ? pts * 3 : 0;                   // 物理同系满24点 +72% ED
      return {
        mode: 'same_type',
        isSameType: true,
        priElems,
        secElems,
        sharedElems,
        primarySecElem,
        sharedLabel: elemToLabel(sharedElems),
        priLabel: elemToLabel(priElems),
        secLabel: elemToLabel(secElems),
        pts,
        skillMult,
        skillBonusPct: Number(((skillMult - 1) * 100).toFixed(1)),
        pierceBonus,
        cbBonus,
        edBonus,
        fcrIasBonus: 0,
        drBonus: 0,
        ksSynBonus: 0,
        crossStrikeRatio: 0,
        title: `★ 同系专精共鸣 (${elemToLabel(sharedElems)})`,
        badgeCls: 'border-amber-400/80 bg-amber-950/85 text-amber-200',
        summary: isPurePhysMatch
          ? `纵向物理尖刀：同系技能倍率 +${((skillMult - 1) * 100).toFixed(1)}% (满24点+18%) · 压碎打击 +${cbBonus}% · 增强伤害 +${edBonus}%`
          : `纵向同系凿穿：同系技能倍率 +${((skillMult - 1) * 100).toFixed(1)}% (满24点+18%) · 敌方抗性穿透 -${pierceBonus}% (满24点-12%)`,
        balanceRule: '同系专精强化单系穿透上限与秒王爆发，配合破免大板/信念/衰老追求极致单系峰值'
      };
    }

    // 异系破壁互补 (Cross-Type / Heterogeneous Discord Resonance)：横向破单系免疫 + 双速与减伤补偿，总收益期望与同系严格对等！
    const skillMult = 1 + pts * 0.0055; // 满24点 +13.2% 跨系技能倍率
    const crossStrikeRatio = pts > 0 ? Number((0.14 + pts * 0.0085).toFixed(4)) : 0; // 1~24点附带 14.9%~34.4% 副修异系破壁伤害（遇主系免疫怪自动 ×1.45 破壁！）
    const fcrIasBonus = Math.round(pts * 0.8); // 满24点 +19% FCR & IAS 攻施双速提档
    const drBonus = Math.round(pts * 0.35);    // 满24点 +8% 物理伤害减少
    const ksSynBonus = Math.round(pts * 0.6);  // 满24点 +14% 基石谐振
    return {
      mode: 'cross_type',
      isSameType: false,
      priElems,
      secElems,
      sharedElems: [],
      primarySecElem,
      sharedLabel: `${elemToLabel(priElems)} × ${elemToLabel(secElems)}`,
      priLabel: elemToLabel(priElems),
      secLabel: elemToLabel(secElems),
      pts,
      skillMult,
      skillBonusPct: Number(((skillMult - 1) * 100).toFixed(1)),
      pierceBonus: 0,
      cbBonus: 0,
      edBonus: 0,
      fcrIasBonus,
      drBonus,
      ksSynBonus,
      crossStrikeRatio,
      crossStrikePct: Number((crossStrikeRatio * 100).toFixed(1)),
      title: `❖ 异系破壁互补 (${elemToLabel(priElems)} × ${elemToLabel(secElems)})`,
      badgeCls: 'border-teal-400/80 bg-teal-950/85 text-teal-200',
      summary: pts > 0
        ? `横向全能破免：跨系倍率 +${((skillMult - 1) * 100).toFixed(1)}% · 主攻附带 ${ (crossStrikeRatio * 100).toFixed(1) }% ${this.ELEMENT_NAMES_CN[primarySecElem] || '异系'}破壁伤(遇主系免疫怪×1.45破免) · 双速 +${fcrIasBonus}% · 减伤 +${drBonus}%`
        : `横向全能破免（投入副修点后激活）：满24点享 +13.2% 跨系倍率 + 34.4% ${this.ELEMENT_NAMES_CN[primarySecElem] || '异系'}破免附伤 + 19% 攻施双速 + 8% 减伤`,
      balanceRule: '异系搭配不拼单系极限穿透，而是以【异系混伤自动绕过单系免疫 + 双速卡高档位 + 物理减伤】实现全词缀通刷，综合 DPS×EHP 期望与同系误差 <4%'
    };
  },

  getSynergyProfileForSlot(sl) {
    const pri = sl?.primaryMastery || 'storm_sorcery';
    const sec = sl?.secondaryMastery || 'horadric_arcanist';
    const b = this.ensureBuild(sl);
    const doc = b.doctrine === 'B' ? 'B' : 'A';
    const secDoc = b.secDoctrine === 'B' ? 'B' : 'A';
    const secTotal = Math.min(24, Math.max(0, (b.secSkills || []).reduce((s, x) => s + (x || 0), 0)));
    const pRow = (this.PRI_DOCTRINE_SYNERGY[pri] || this.PRI_DOCTRINE_SYNERGY.storm_sorcery)[doc];
    const sSpec = getSecondaryDoctrineSpec(sec, secDoc);
    const sRow = sSpec.syn || this.SEC_PASSIVE_SYNERGY[sec] || this.SEC_PASSIVE_SYNERGY.horadric_arcanist;
    const resProf = this.getDualMasteryResonanceProfile(pri, sec, doc, secDoc, secTotal);
    return {
      pri, sec, doc, secDoc,
      aoePerLvl: pRow[0], sinToAoe: pRow[1], sinPerLvl: pRow[2], aoeToSin: pRow[3], crossPerLvl: pRow[4],
      util0ToMain: 0.008, util1ToMain: 0.011, mainToUtil1: 0.012,
      biasTag: pRow[5], secAoePerPt: sRow[0], secSinPerPt: sRow[1], secBiasTag: sRow[2],
      resonance: resProf
    };
  },

  // 计算本分支核心机制技 (槽位1) 受本路线两项主攻基础投入点反哺的协同倍率 (+1.2%/级 + 槽位0 +0.8%/级，仅计基础硬点数！)
  calcUtilityCoreSynergyMultiplier(sl) {
    const b = this.ensureBuild(sl);
    const [r0, , r2, r3, r4, r5] = b.priSkills || [0, 0, 0, 0, 0, 0];
    const isDocB = b.doctrine === 'B';
    const mainHardPts = isDocB ? ((r4 || 0) + (r5 || 0)) : ((r2 || 0) + (r3 || 0));
    return 1 + (r0 || 0) * 0.008 + mainHardPts * 0.012;
  },

  calcPrimarySkillMultiplier(sl, skillKind, includeKeystoneDisplay = false) {
    const b = this.ensureBuild(sl);
    const prof = this.getSynergyProfileForSlot(sl);
    const [r0, r1, r2, r3, r4, r5] = b.priSkills || [0, 0, 0, 0, 0, 0];
    const secTotal = Math.min(24, Math.max(0, (b.secSkills || []).reduce((s, x) => s + (x || 0), 0)));
    const isDocB = prof.doc === 'B';
    const activeAoeRk = isDocB ? r4 : r2;
    const activeSinRk = isDocB ? r5 : r3;
    const utilHardSyn = (r0 || 0) * prof.util0ToMain + (r1 || 0) * prof.util1ToMain;
    const tier1Mult = secTotal >= 6 ? (1.12 * (1 + secTotal * 0.0075)) : 1.0;
    const tier2Mult = secTotal >= 18 ? 1.08 : 1.0;
    const ksMult = includeKeystoneDisplay ? (tier1Mult * tier2Mult) : tier2Mult;
    const dualResMult = prof.resonance ? prof.resonance.skillMult : 1.0;
    if (skillKind === 'chain_light') {
      const secMod = (1 + secTotal * prof.secAoePerPt) * dualResMult;
      const rawM = (1 + activeAoeRk * prof.aoePerLvl) * (1 + activeSinRk * prof.sinToAoe + utilHardSyn) * secMod * ksMult;
      return Number.isFinite(rawM) ? Math.min(18.0, Math.max(1.0, rawM)) : 1.0;
    }
    if (skillKind === 'light_bolt') {
      const secMod = (1 + secTotal * prof.secSinPerPt) * dualResMult;
      const rawM = (1 + activeSinRk * prof.sinPerLvl) * (1 + activeAoeRk * prof.aoeToSin + utilHardSyn) * secMod * ksMult;
      return Number.isFinite(rawM) ? Math.min(18.0, Math.max(1.0, rawM)) : 1.0;
    }
    return 1.0;
  },

  switchSecDoctrine(secDocCode) {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const b = this.ensureBuild(sl);
    const next = secDocCode === 'B' ? 'B' : 'A';
    if (b.secDoctrine === next) return;
    const secSpentNow = (b.secSkills || []).reduce((a, x) => a + (x || 0), 0);
    if (secSpentNow > 0) {
      const curSpec = getSecondaryDoctrineSpec(sl.secondaryMastery, b.secDoctrine || 'A');
      SoundFx.socketClink();
      showToast(`🔒 副专精已投入 ${secSpentNow} 点技能，支援倾向已定契锁定为【${curSpec.title}】！请先点击右上角【✦ 洗点】退回技能点后再改选倾向`, 'warn');
      return;
    }
    b.secDoctrine = next;
    const sSpec = getSecondaryDoctrineSpec(sl.secondaryMastery, next);
    const st = getHeroAggregatedStats();
    if (Game.combat && Game.combat.hero) {
      Game.combat.hero.maxHp = st.maxHp;
      Game.combat.hero.maxMana = st.maxMana;
      Game.combat.hero.hp = Math.min(Game.combat.hero.hp, st.maxHp);
      Game.combat.hero.mana = Math.min(Game.combat.hero.mana, st.maxMana);
      Game.combat.hero.totalF = calcMasteryActionFrames(Game.combat.hero.skillKind || 'chain_light', st);
      Game.combat.hero.actionF = Math.max(1, Math.floor(Game.combat.hero.totalF * 0.45));
    }
    SoundFx.cubeTransmute();
    ChronicleRuntime.syncLedgerScopesAndSave();
    pushLog(`❖ 副修支援倾向切换：【${sl.heroName}】副专精已切换至【${sSpec.title}】（18点显化：${sSpec.manifestTitle}）！`, 'text-amber-300 font-bold');
    showToast(`已切换副修支援倾向为【${sSpec.title}】（投入技能点后将定契锁定）`, 'gold');
    renderAll();
  },

  switchDoctrine(docCode) {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const b = this.ensureBuild(sl);
    const next = docCode === 'B' ? 'B' : 'A';
    if (b.doctrine === next) return;
    const priSpentNow = (b.priSkills || []).reduce((a, x) => a + (x || 0), 0);
    if (priSpentNow > 0) {
      const curPriSpec = MASTERY_DOCTRINES[sl.primaryMastery]?.[b.doctrine || 'A'];
      SoundFx.socketClink();
      showToast(`🔒 主专精已投入 ${priSpentNow} 点技能，流派路线已定契锁定为【${curPriSpec ? curPriSpec.title : b.doctrine}】！请先点击右上角【✦ 洗点】退回技能点后再改选路线`, 'warn');
      return;
    }
    b.doctrine = next;
    if (typeof StageBridge !== 'undefined') StageBridge.smoothHeroX = null;
    if (!(sl.primaryMastery === 'holy_crusader' && next === 'A')) ChronicleRuntime.orbitingHammers = 0;
    if (!(sl.primaryMastery === 'shadow_assassin' && next === 'A')) { ChronicleRuntime.activeSentries = 0; ChronicleRuntime.trapOverloadCharges = 0; }
    if (!(sl.primaryMastery === 'shadow_assassin' && next === 'B')) { ChronicleRuntime.martialCharges = 0; if (Game.combat) Game.combat.shadowFadeTicks = 0; }
    if (!(sl.primaryMastery === 'primal_druid' && next === 'A') && Game.combat) Game.combat.hurricaneArmorTicks = 0;
    if (!(sl.primaryMastery === 'primal_druid' && next === 'B') && Game.combat) Game.combat.feralRageTicks = 0;
    if (Game.combat) { Game.combat.dualAoeTacticalCd = 0; Game.combat.dualAoeZoneTicks = 0; Game.combat.dualAoeZoneDmg = 0; }
    if (Game.combat && Game.combat.hero) {
      Game.combat.hero.totalF = calcMasteryActionFrames(Game.combat.hero.skillKind || 'chain_light', getHeroAggregatedStats());
      Game.combat.hero.actionF = Math.max(1, Math.floor(Game.combat.hero.totalF * 0.45));
    }
    const docSpec = MASTERY_DOCTRINES[sl.primaryMastery]?.[next];
    SoundFx.cubeTransmute();
    ChronicleRuntime.syncLedgerScopesAndSave();
    pushLog(`⚔ 流派路线切换：【${sl.heroName}】已切换至【${docSpec ? docSpec.title : next}】(${docSpec ? docSpec.tag : ''})！`, 'text-amber-300 font-bold');
    showToast(`已切换主专精流派为【${docSpec ? docSpec.title : next}】`, 'gold');
    renderAll();
  },

  allocateAttr(attrKey, amount = 1) {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const b = this.ensureBuild(sl);
    const pools = this.getPointPools(sl);
    const add = Math.min(amount, pools.unspentStat);
    if (add <= 0) {
      showToast('当前没有剩余可分配的属性点，刷怪升级后每级可获 +5 点', 'info');
      return;
    }
    b[attrKey] = (b[attrKey] || 0) + add;
    const st = getHeroAggregatedStats();
    Game.combat.hero.maxHp = st.maxHp;
    Game.combat.hero.maxMana = st.maxMana;
    if (attrKey === 'vit') Game.combat.hero.hp = Math.min(st.maxHp, Game.combat.hero.hp + add * 6);
    if (attrKey === 'ene') Game.combat.hero.mana = Math.min(st.maxMana, Game.combat.hero.mana + add * 5);
    SoundFx.socketClink();
    ChronicleRuntime.syncLedgerScopesAndSave();
    renderAll();
  },

  smartAllocateArchetype(mode = 'str156') {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const b = this.ensureBuild(sl);
    const pools = this.getPointPools(sl);
    if (pools.unspentStat <= 0) {
      showToast('当前没有未分配的属性点（可先点击【✦ 洗点】重置后再一键流派配点）', 'info');
      return;
    }
    const stNow = getHeroAggregatedStats();
    let addedPrimary = 0;
    let rem = pools.unspentStat;
    let label = '力量';
    if (mode === 'dex136') {
      const curDex = stNow.total_dexterity || (25 + b.dex);
      const needDex = Math.max(0, 136 - curDex);
      addedPrimary = Math.min(needDex, rem);
      b.dex += addedPrimary;
      rem -= addedPrimary;
      b.vit += rem;
      label = '敏捷';
    } else if (mode === 'ene120') {
      const curEne = stNow.total_energy || (25 + b.ene);
      const needEne = Math.max(0, 120 - curEne);
      addedPrimary = Math.min(needEne, rem);
      b.ene += addedPrimary;
      rem -= addedPrimary;
      b.vit += rem;
      label = '精力';
    } else {
      const curStr = stNow.total_strength || (25 + b.str);
      const needStr = Math.max(0, 156 - curStr);
      addedPrimary = Math.min(needStr, rem);
      b.str += addedPrimary;
      rem -= addedPrimary;
      b.vit += rem;
      label = '力量';
    }
    const stAfter = getHeroAggregatedStats();
    Game.combat.hero.maxHp = stAfter.maxHp;
    Game.combat.hero.hp = stAfter.maxHp;
    Game.combat.hero.maxMana = stAfter.maxMana;
    Game.combat.hero.mana = stAfter.maxMana;
    SoundFx.cubeTransmute();
    ChronicleRuntime.syncLedgerScopesAndSave();
    showToast(`流派配点完成：${label} +${addedPrimary}，体力 +${rem}（生命 ${stAfter.maxHp} / 法力 ${stAfter.maxMana}）`, 'gold');
    renderAll();
  },

  smartAllocate156StrThenVit() {
    return this.smartAllocateArchetype('str156');
  },

  allocateSkill(treeKind, idx, amount = 1) {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const b = this.ensureBuild(sl);
    const pools = this.getPointPools(sl);
    if (pools.unspentSkill <= 0) {
      showToast('当前没有可用技能点，每升 1 级获得 +1 点专精技能点', 'info');
      return;
    }
    const isSec = treeKind !== 'pri';
    const cap = isSec ? 12 : 20;
    const arr = isSec ? b.secSkills : b.priSkills;
    if (idx < 0 || idx >= arr.length) return;
    if (!isSec) {
      const curDocHere = b.doctrine === 'B' ? 'B' : 'A';
      const isInactiveBranchSlot = (curDocHere === 'A' && (idx === 4 || idx === 5)) || (curDocHere === 'B' && (idx === 2 || idx === 3));
      if (isInactiveBranchSlot) {
        const targetRoute = curDocHere === 'A' ? 'B' : 'A';
        const curPriTitle = MASTERY_DOCTRINES[sl.primaryMastery]?.[curDocHere]?.title || `路线${curDocHere}`;
        const priSpentHere = (b.priSkills || []).reduce((s, v) => s + (v || 0), 0);
        SoundFx.socketClink();
        showToast(
          priSpentHere > 0
            ? `🔒 当前主专精已定契为【${curPriTitle}】，无法向路线${targetRoute}专属技能加点！（如需改玩路线${targetRoute}，请先点击右上【✦ 洗点】）`
            : `🔒 当前预选为【${curPriTitle}】，请先在上方点击切换至【路线${targetRoute}】后再为该路线技能加点！`,
          'warn'
        );
        return;
      }
    }
    const cur = arr[idx] || 0;
    const secSumBefore = (b.secSkills || []).reduce((a, x) => a + (x || 0), 0);
    if (isSec && secSumBefore >= 24) {
      showToast('35% 副专精总池已达 24 点铁律上限（已解锁 18 点二阶战场显化）！其余技能点请投入主专精协同槽', 'warn');
      return;
    }
    if (cur >= cap) {
      showToast(!isSec ? '主专精基础技能等级已达修会经典上限 Lv.20（可通过装备+技能继续突破）' : '副专精单槽上限 Lv.12（总池封顶 24 点，建议搭配跨界主动技凑满 18 点二阶显化）！', 'warn');
      return;
    }
    const treeRem = isSec ? Math.max(0, 24 - secSumBefore) : 999;
    const add = Math.min(Math.max(1, Math.floor(amount || 1)), pools.unspentSkill, cap - cur, treeRem);
    if (add <= 0) return;
    arr[idx] = cur + add;
    const secSumAfter = (b.secSkills || []).reduce((a, x) => a + (x || 0), 0);
    const stAfter = getHeroAggregatedStats();
    if (Game.combat && Game.combat.hero) {
      Game.combat.hero.maxHp = stAfter.maxHp;
      Game.combat.hero.maxMana = stAfter.maxMana;
      Game.combat.hero.hp = Math.min(Game.combat.hero.hp, stAfter.maxHp);
      Game.combat.hero.mana = Math.min(Game.combat.hero.mana, stAfter.maxMana);
    }
    if (isSec && secSumBefore < 18 && secSumAfter >= 18) {
      const sSpec = getSecondaryDoctrineSpec(sl.secondaryMastery, b.secDoctrine);
      SoundFx.levelUpChime();
      pushLog(`★ 副专精满 18 点【二阶战场显化】已降临：${sSpec.manifestTitle} — ${sSpec.manifestDesc}！`, 'q-unique font-bold');
      showToast(`二阶战场显化已解锁：${sSpec.manifestTitle}`, 'gold');
    }
    SoundFx.socketClink();
    ChronicleRuntime.syncLedgerScopesAndSave();
    renderAll();
  },

  executeAkaraRespec() {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const b = this.ensureBuild(sl);
    const pools = this.getPointPools(sl);
    if (pools.spentStat === 0 && pools.spentSkill === 0) {
      showToast('当前尚未分配任何属性或技能点，无需洗点', 'info');
      return;
    }
    let usedSource = '阿卡拉任务免费洗点';
    if ((b.respecTokens ?? 3) > 0) {
      b.respecTokens = (b.respecTokens ?? 3) - 1;
      usedSource = `阿卡拉任务洗点 (剩余免费 ${b.respecTokens} 次)`;
    } else if (typeof Stage7Runtime !== 'undefined' && (Stage7Runtime.absolutionTokens || 0) > 0) {
      Stage7Runtime.absolutionTokens -= 1;
      usedSource = `消耗 1 枚【赦免徽章】(剩余 ${Stage7Runtime.absolutionTokens} 枚)`;
    } else {
      showToast('3 次阿卡拉免费洗点已用尽！请讨伐地狱四幕首领收集四色精华，在工坊第 7 页熔铸【赦免徽章】后再行洗点', 'warn');
      return;
    }
    b.str = 0; b.dex = 0; b.vit = 0; b.ene = 0;
    b.priSkills = [0, 0, 0, 0, 0, 0];
    b.secSkills = [0, 0, 0, 0];
    ChronicleRuntime.activeSentries = 0;
    ChronicleRuntime.trapOverloadCharges = 0;
    ChronicleRuntime.martialCharges = 0;
    ChronicleRuntime.orbitingHammers = 0;
    if (typeof StageBridge !== 'undefined') StageBridge.smoothHeroX = null;
    if (Game.combat) {
      Game.combat.dualAoeTacticalCd = 0;
      Game.combat.dualAoeZoneTicks = 0;
      Game.combat.dualAoeZoneDmg = 0;
      Game.combat.shadowFadeTicks = 0;
      Game.combat.hurricaneArmorTicks = 0;
      Game.combat.feralRageTicks = 0;
      Game.combat.arrowRainTicks = 0;
    }
    const st = getHeroAggregatedStats();
    Game.combat.hero.maxHp = st.maxHp;
    Game.combat.hero.maxMana = st.maxMana;
    Game.combat.hero.hp = Math.min(Game.combat.hero.hp, st.maxHp);
    Game.combat.hero.mana = Math.min(Game.combat.hero.mana, st.maxMana);
    SoundFx.cubeTransmute();
    ChronicleRuntime.syncLedgerScopesAndSave();
    showToast(`洗点重塑完成（${usedSource}）！全部属性/技能点已退回，主/副专精 A/B 路线锁已同步解除`, 'gold');
    renderAll();
  },
};
