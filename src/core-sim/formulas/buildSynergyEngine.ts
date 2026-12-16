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
import { ChronicleRuntime, Stage7Runtime } from '../v4/hostSession/shellRuntimeFacadeV4';
import { SHIELD_BASE_BLOCK_MAP, calcRequiredDexForTargetBlock } from './animBreakpoints';
import { getHeroAggregatedStats, getEquippedConversionElem, syncLiveVitalsToAggregatedCaps, getActiveMasteryKit, buildDefaultGambitsForMastery, calcHeroLevelDamageScale, calcMasteryActionFrames, ensureSlotQuestRewards, isRealBlockShieldEquipped } from './statsAndPierce';
import {
  activeOskillEffectsV2,
  createCombatStateV2,
  evaluateFifthSlotGambitTickV2,
  calcSubMasteryConversionAlpha,
  calcSubMasteryMoreMultiplier,
  evalNodeModifierAtRank,
  formatSecondaryNodeLiveTextV2,
  getMasteryPluginV2,
  getPrimaryDoctrineV2,
  getSecondaryDoctrineV2,
  resolveKeystoneForTagsV2,
  syncSlotCharBuildV2,
} from '../v4/hostSession/shellMasteryProjectionV4';
import { computeHostSlotPrimaryHardSumV4, getMasteryDualBranchSpecsV4, resolveMasteryCodeForHostSlotV4 } from '../v4/hostSession/v4BranchIdentityV4';
import { getClassExpertiseViewV4 } from '../v4/hostSession/v41BuildSyncHelperV4';

export function calcSecondaryCrossSkillProfile(secKey, secDoc, s3Rank, secTotal, heroStats = null, heroLvl = 85) {
  const s3 = Math.max(0, Math.min(12, Math.floor(s3Rank || 0)));
  const tot = Math.max(0, Math.min(24, Math.floor(secTotal || 0)));
  const doc = secDoc === 'B' ? 'B' : 'A';
  const gearInhSoft = heroStats ? Math.max(0, Math.floor(Number(heroStats.v41_inheritance_soft || 0))) : 0;
  const active = s3 > 0 || tot >= 6;
  const awakenBonus = tot >= 6 ? 1 : 0;
  const manifestBonus = tot >= 18 ? 2 : 0;
  const effRank = active ? Math.min(35, s3 + awakenBonus + manifestBonus + gearInhSoft) : 0;
  const r = Math.max(1, effRank);

  const gearCdr = heroStats ? Math.max(0, (heroStats.cross_skill_cdr_pct || 0)) : Math.min(55, Math.round(s3 * 2.5));
  const cdrRatio = Math.min(0.55, gearCdr / 100);
  const periodTicks = Math.max(28, Math.round(76 * (1 - cdrRatio)));
  const cooldownSec = (periodTicks / 25).toFixed(2);
  const ksBonusFromS3 = Math.round(s3 * 1.2);

  const pScale = typeof calcHeroLevelDamageScale === 'function' ? calcHeroLevelDamageScale(heroLvl) : 1.0;
  const ksStat = heroStats ? (heroStats.keystone_synergy_pct || 0) : ksBonusFromS3;
  const ksMult = (1 + (ksStat + r * 4.5) / 100) * (tot >= 18 ? 1.12 : 1.0);
  const isPhysCrossOnly = secKey === 'zealot_penitent' || (secKey === 'valkyrie_ranger' && doc === 'A') || (secKey === 'primal_druid' && doc === 'B');
  const crossOverloadMult = (!isPhysCrossOnly && heroStats && (heroStats.ks_elem_overload || 0) > 0) ? 1.32 : 1.0;
  const baseCross = Math.max(24, Math.round((250 + r * 36) * pScale * ksMult * crossOverloadMult));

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
  const secSpecV2 = getSecondaryDoctrineV2(secKey || 'horadric_arcanist', secDoc || 'A');
  const node = secSpecV2.passiveNodes[Math.max(0, Math.min(2, idx || 0))];
  return formatSecondaryNodeLiveTextV2(node, rk);
}


export function buildDualMasteryAllocationPlan(priInput, secInput, doc = 'A', secDoc = 'A', liveSlot = null) {
  const pri = MASTERY_DEFS[priInput] ? priInput : 'storm_sorcery';
  const sec = (MASTERY_DEFS[secInput] && secInput !== pri)
    ? secInput
    : (Object.keys(MASTERY_DEFS).find(k => k !== pri) || 'horadric_arcanist');
  const dA = doc === 'B' ? 'B' : 'A';
  const dS = secDoc === 'B' ? 'B' : 'A';

  const baseKit = MASTERY_SKILL_KITS[pri] || MASTERY_SKILL_KITS.storm_sorcery;
  const docInfo = (MASTERY_DOCTRINES[pri] && MASTERY_DOCTRINES[pri][dA]) || MASTERY_DOCTRINES.storm_sorcery.A;
  const ov = (dA === 'B' && docInfo.overrideKit) ? docInfo.overrideKit : null;
  const isMartial = ov ? Boolean(ov.isMartial) : Boolean(baseKit.isMartial);
  const isTrapRanged = ov ? Boolean(ov.isTrapRanged) : Boolean(baseKit.isTrapRanged);
  const isDualAoe = ov ? Boolean(ov.isDualAoeRoute) : Boolean(baseKit.isDualAoeRoute);

  const util0Sk = (ov && ov.util0) ? ov.util0 : baseKit.skills.curse_lr;
  const util1Sk = (ov && ov.util1) ? ov.util1 : baseKit.skills.static_field;
  const aoeSk = ov ? ov.aoe : baseKit.skills.chain_light;
  const sinSk = ov ? ov.single : baseKit.skills.light_bolt;
  const secDocSpec = getSecondaryDoctrineSpec(sec, dS);
  const secSkills = secDocSpec.skills;

  const isMatchingLive = Boolean(liveSlot && liveSlot.primaryMastery === pri && liveSlot.secondaryMastery === sec);
  const liveSt = isMatchingLive ? getHeroAggregatedStats() : null;
  const hasElemOverloadLive = Boolean(liveSt && (liveSt.ks_elem_overload || 0) > 0);
  const isHardcore = Boolean(liveSlot && liveSlot.realm === 'hardcore');

  let archetypeTitle = '';
  let strTarget = 156;
  let dexTarget = 25;
  let eneTarget = 25;
  let strTargetLabel = '面板 156';
  let dexTargetLabel = '不加 (底25)';
  let vitTargetLabel = '其余全灌 (260+)';
  let eneTargetLabel = '不加 (底25)';
  let strReason = '';
  let dexReason = '';
  let vitReason = '';
  let eneReason = '';
  let excessSplit = { str: 0, dex: 0, vit: 1, ene: 0 };

  if (pri === 'valkyrie_ranger') {
    const needEne = dA === 'B' || sec === 'storm_sorcery' || sec === 'horadric_arcanist';
    archetypeTitle = dA === 'B' ? '雷霆裂变标枪 · 高敏满穿+冥思续航流' : '满穿物理排箭 · 高敏远程增伤流';
    strTarget = 156;
    dexTarget = 185;
    eneTarget = needEne ? 120 : 25;
    strTargetLabel = '面板 156';
    dexTargetLabel = isHardcore ? '面板 185 (满穿线)' : '主力 185 → 240+';
    vitTargetLabel = isHardcore ? '专家全灌 (260+)' : '面板 220+ (45%余点)';
    eneTargetLabel = needEne ? '面板 120' : '不加 (底25)';
    strReason = '穿风之力/精神盾/重甲，激活 156【君主统御】+4%物免/+8%全抗/+5%压碎，顺享 +0.9%/点武器ED';
    dexReason = '游侠专属核心：183 敏裸装满 100% 穿刺，每点额外转化 +1.6% 远程ED、暴击及双弩格挡/22%身法闪避';
    vitReason = isHardcore ? '专家模式达 185 敏满穿后全部灌体防暴毙' : '保底 220+ 体力吃副手 CTA 乘算，防远程齐射与电鬼秒杀';
    eneReason = needEne ? '激活 120【冥思护盾】22%法力抵伤 + 6%FCR，防高频裂变雷标断蓝并享 +15.2% 附武增伤' : '物理排箭靠装备吸蓝词缀即可满蓝循环，省下点数灌敏体';
    excessSplit = isHardcore ? { str: 0, dex: 0, vit: 1, ene: 0 } : { str: 0, dex: 0.55, vit: 0.45, ene: 0 };
  } else if (pri === 'holy_crusader' && dA === 'B') {
    const needEne = sec === 'storm_sorcery' || sec === 'horadric_arcanist';
    archetypeTitle = '撒卡兰姆剑盾 / RATA铁壁满格挡流';
    strTarget = 156;
    dexTarget = 148;
    eneTarget = needEne ? 120 : 25;
    strTargetLabel = '面板 156';
    dexTargetLabel = '面板 148 (75%满挡)';
    vitTargetLabel = '其余全灌 (280+)';
    eneTargetLabel = needEne ? '面板 120' : '不加 (底25)';
    strReason = '激活 156【君主统御】+4%物免/+8%全抗/+5%CB，提供近战ED并提高 RATA 护甲折算点伤';
    dexReason = '越过 136【幻化剑圣极意】(+10%IAS/+6%CB/1.65×暴伤)，配合本命神圣之盾锁死 75% 满盾格挡与 RATA 点伤';
    vitReason = '全部剩余点灌入体力，配合 75% 满格挡与 85% 高抗上限构筑红门正面硬刚血池';
    eneReason = needEne ? '辅修奥法系补至 120 精开启 22% 法力抵伤护盾与 +15.2% 奥术附武乘区' : '热诚与盾击蓝耗极低，无需投入精力';
    excessSplit = { str: 0, dex: 0, vit: 1, ene: 0 };
  } else if ((pri === 'zealot_penitent' && dA === 'A') || (pri === 'shadow_assassin' && dA === 'B')) {
    const isAsnB = pri === 'shadow_assassin';
    archetypeTitle = isAsnB ? '十字双爪凤凰 · 敏力双规避武学流' : '亚瑞特双持旋风 · 力敏重装破甲流';
    strTarget = 156;
    dexTarget = hasElemOverloadLive ? 136 : (isAsnB ? 152 : 140);
    eneTarget = 25;
    strTargetLabel = '面板 156';
    dexTargetLabel = `面板 ${dexTarget}`;
    vitTargetLabel = '其余全灌 (270+)';
    eneTargetLabel = '不加 (底25)';
    strReason = '穿巨神之刃/重甲并激活 156【君主统御】+4%物免/+8%全抗/+5%CB，每点提供 +0.9% 近战ED';
    dexReason = hasElemOverloadLive
      ? `够穿幻化之刃/神爪并激活 136【剑圣极意】+10%IAS/+6%CB（当前已镶元素超载锁0暴击，无需再堆额外暴击敏）`
      : `穿幻化之刃/精英爪，激活 136【剑圣极意】(+10%IAS/+6%CB/1.65×暴伤)，同步叠加${isAsnB ? '双爪格挡(56%上限)' : '双刃招架(38%上限)'}与22%身法闪避`;
    vitReason = '近战贴脸核心容错，剩余点数 100% 灌入体力并由 CTA / 橡木 / 战旗乘算放大';
    eneReason = '双持高频击中配合吸蓝词缀或双马赛克即可永动，0 精力投入';
    excessSplit = { str: 0, dex: 0, vit: 1, ene: 0 };
  } else if ((pri === 'zealot_penitent' && dA === 'B') || (pri === 'primal_druid' && dA === 'B')) {
    const isDruB = pri === 'primal_druid';
    archetypeTitle = isDruB ? '太古狼熊巨兽 · 橡木高体压碎流' : '沸血双手重武 · 高体狂暴裂斩流';
    strTarget = 165;
    dexTarget = hasElemOverloadLive ? 105 : 136;
    eneTarget = 25;
    strTargetLabel = '面板 165';
    dexTargetLabel = `面板 ${dexTarget}`;
    vitTargetLabel = '其余全灌 (300~420+)';
    eneTargetLabel = '不加 (底25)';
    strReason = '稳拿一切双手重槌/原初雷霆长戟，激活 156【君主统御】减伤全抗CB并转化 +0.9%/点近战ED';
    dexReason = hasElemOverloadLive
      ? '已镶元素超载锁 0 暴击，仅需满足武器敏捷门槛并蹭取无盾身法闪避'
      : '必开 136【幻化剑圣极意】(+10%IAS/+6%CB/1.65×暴伤)，无盾形态下同时转化 ~11% 身法闪避';
    vitReason = isDruB
      ? '主修自带 +35% 橡木智者最大生命乘区，1 点体力配 CTA 折算 ~11 点真血，全灌体力破 4500+ 血'
      : '路线 B 沸血燃血机制依赖厚实血池支撑，剩余点数全部灌入体力';
    eneReason = '双手重击低频高伤，靠吸蓝或击杀回蓝即可，0 精力投入';
    excessSplit = { str: 0, dex: 0, vit: 1, ene: 0 };
  } else {
    // 纯法系 & 机关哨卫主修 (!isMartial)
    const isShieldBlockTank = (pri === 'holy_crusader' && dA === 'A') || (sec === 'holy_crusader' && dS === 'A');
    const isHighCritSec = (sec === 'shadow_assassin' && dS === 'B') || sec === 'valkyrie_ranger' || (sec === 'holy_crusader' && dS === 'B') || (sec === 'storm_sorcery' && dS === 'B') || (sec === 'horadric_arcanist' && dS === 'B');
    if (isShieldBlockTank) {
      // v85 修复 #5：按当前真实持盾基底、等级、神圣之盾及副修圣堂格挡节点动态反算达成 75% 满格挡所需敏捷（未持格挡盾时绝不虚报满挡）
      const defaultCrusASecS2 = 5;
      const liveSecSkills = (isMatchingLive && liveSlot?.charBuild?.secSkills) ? liveSlot.charBuild.secSkills : [4, 12, defaultCrusASecS2, 3];
      const liveSecSum = (liveSecSkills || []).reduce((s: number, v: number) => s + (v || 0), 0);
      const effSecS2 = liveSecSum > 0 ? Math.min(12, liveSecSkills[2] || 0) : defaultCrusASecS2;
      const effSecManifest = liveSecSum > 0 ? (liveSecSum >= 18) : true;
      const secBlockPostAdd = (() => {
        const sDocV2 = getSecondaryDoctrineV2(sec, dS);
        let blkSum = 0;
        for (const nd of sDocV2.passiveNodes) {
          const rHere = nd.slotIndex === 2 ? effSecS2 : (liveSecSum > 0 ? Math.min(12, liveSecSkills[nd.slotIndex] || 0) : 0);
          for (const md of nd.modifiers) {
            if (md.stat === 'shield_block_post_pct') blkSum += evalNodeModifierAtRank(md, rHere);
          }
        }
        if (effSecManifest) {
          for (const b18 of sDocV2.manifestation.passiveBonusesAt18) {
            if (b18.stat === 'shield_block_post_pct') blkSum += b18.value;
          }
        }
        return blkSum;
      })();
      const hasLiveBlockShield = Boolean(isMatchingLive && isRealBlockShieldEquipped());
      const offShieldIt = hasLiveBlockShield ? Game.equipped?.shield : null;
      const shieldBaseBlk = hasLiveBlockShield ? (SHIELD_BASE_BLOCK_MAP[offShieldIt?.baseId || 'monarch'] || 42) : 42;
      const holyShieldBaseAdd = pri === 'holy_crusader' ? 32 : 0;
      let shieldEquipBonus = 0;
      if (hasLiveBlockShield && liveSt) {
        shieldEquipBonus = Math.max(0, (liveSt.raw_shield_base_block || (shieldBaseBlk + holyShieldBaseAdd)) - shieldBaseBlk - holyShieldBaseAdd);
      }
      const heroLvlForBlk = (isMatchingLive && liveSlot?.level) ? liveSlot.level : 88;
      const solvedMaxBlkDex = calcRequiredDexForTargetBlock(75, shieldBaseBlk + holyShieldBaseAdd, shieldEquipBonus, secBlockPostAdd, heroLvlForBlk);

      strTarget = 156;
      if (isMatchingLive && !hasLiveBlockShield) {
        archetypeTitle = '圣盾双防法坦 · 待佩盾牌激活满格挡';
        dexTarget = hasElemOverloadLive ? 25 : 136;
        eneTarget = 130;
        dexTargetLabel = hasElemOverloadLive ? '未持盾·0投入(佩盾后反算满挡)' : '未持盾·136敏基石(佩盾后反算75%满挡)';
        dexReason = '当前副手未佩戴可格挡盾牌，暂不透支敏捷；换上盾牌后洗点重配将按盾基底与等级精准反算 75% 满格挡';
      } else if (isMatchingLive && hasLiveBlockShield) {
        archetypeTitle = '神圣满格挡 · 75%真满挡圣盾+冥思双防法坦流';
        dexTarget = Math.max(136, solvedMaxBlkDex);
        eneTarget = dexTarget > 185 ? 120 : 130;
        dexTargetLabel = `面板 ${dexTarget} (当前盾精准75%满挡)`;
        dexReason = `按当前盾牌基底(${shieldBaseBlk}%${holyShieldBaseAdd ? '+圣盾32%' : ''}${shieldEquipBonus ? `+词缀${shieldEquipBonus}%` : ''})、Lv.${heroLvlForBlk} 与副修圣堂(+${secBlockPostAdd}%格挡)动态反算达 75% 满格挡`;
      } else {
        archetypeTitle = '神圣满格挡 · 动态满挡圣盾+120精冥思双防法坦流';
        dexTarget = pri === 'holy_crusader' ? 148 : 271;
        eneTarget = 120;
        dexTargetLabel = pri === 'holy_crusader' ? '面板 136~152 (圣盾75%满挡)' : '面板 176~271 (按盾基底反算75%满挡)';
        dexReason = '按公式 floor(盾基底×(敏-15)/(2×等级))+副修圣堂格挡动态反算（Lv.88 副修圣堂持暴风盾约176敏满挡，普通君主盾约271敏满挡）';
      }
      strTargetLabel = '面板 156';
      vitTargetLabel = isHardcore ? '专家全灌余点' : '主力灌体 (75%余点)';
      eneTargetLabel = isHardcore ? `面板 ${eneTarget}` : `${eneTarget} → 220+ (25%余点)`;
      strReason = '穿君主盾/重甲并激活 156【君主统御】+4%物免/+8%全抗（纯法系力量不加伤害，够 156 即停）';
      vitReason = '75%真满格挡+冥思护盾双重减伤之上撑高基础生命池，吃副手 CTA 乘算';
      eneReason = '激活 120【冥思护盾】22%~32%法力抵伤 + 6%FCR，且每点精力按 +1.0% 汇入桶2法系加法增伤池';
      excessSplit = isHardcore ? { str: 0, dex: 0, vit: 1, ene: 0 } : { str: 0, dex: 0, vit: 0.75, ene: 0.25 };
    } else if (!hasElemOverloadLive && isHighCritSec) {
      archetypeTitle = '法术暴击协同 · 136敏极意+冥思增伤流';
      strTarget = 156;
      dexTarget = 136;
      eneTarget = 140;
      strTargetLabel = '面板 156';
      dexTargetLabel = '面板 136 (若镶超载改0)';
      vitTargetLabel = isHardcore ? '专家全灌 (260+)' : '主力灌体 (70%余点)';
      eneTargetLabel = isHardcore ? '面板 140' : '140 → 240+ (30%余点)';
      strReason = '够穿 4 孔【精神】君主盾(+2全技/+35%FCR/+55%FHR)并拿 156 减伤全抗基石；纯法系多点力量无增伤';
      dexReason = '配合副修暴击加成点出 136【剑圣极意】享 1.65× 法术暴伤与 ~12% 暴击（※若后期镶嵌【★元素超载】锁0暴击，洗点将敏捷归零改灌精体）';
      vitReason = '撑高法坦有效血量并提升打击恢复(FHR)，防高誓约精英突脸打断施法';
      eneReason = '开启 120【冥思护盾】22%~32%法力抵伤 + 6%FCR，每点精力按 +1.0% 汇入桶2法系加法增伤池';
      excessSplit = isHardcore ? { str: 0, dex: 0, vit: 1, ene: 0 } : { str: 0, dex: 0, vit: 0.70, ene: 0.30 };
    } else {
      archetypeTitle = hasElemOverloadLive ? '★元素超载(0敏) · 冥思高精法皇流' : '赫拉迪姆冥思 · 0敏精体双修法皇流';
      strTarget = 156;
      dexTarget = 25;
      eneTarget = isHardcore ? 135 : 175;
      strTargetLabel = '面板 156';
      dexTargetLabel = '不加 (0投入)';
      vitTargetLabel = isHardcore ? '专家全灌 (280+)' : '主力灌体 (65%余点)';
      eneTargetLabel = isHardcore ? '面板 135' : '175 → 291封顶 (35%余点)';
      strReason = '凑面板 156 穿【精神】君主盾并激活 +4%物免/+8%全抗基石（若穿双职骨杖套不拿君主盾，仅够穿胸甲即可）';
      dexReason = hasElemOverloadLive
        ? '已镶嵌【★元素超载】锁死 0% 暴击换 1.32× 独立常驻乘区，敏捷暴击完全作废，严格 0 投入！'
        : '主流配【★元素超载】享 1.32× 常驻元素/纯魔增伤(锁0暴击)，省下百余点敏捷全灌精力与体力收益更高';
      vitReason = '高血量配合冥思法力抵伤形成血蓝双池承伤，经 CTA / 橡木乘算后硬吃深渊齐射';
      eneReason = '法系核心属性：120 精开 22%~32% 法力抵伤+6%FCR，每点额外精力按 +1.0% 汇入桶2加法增伤池';
      excessSplit = isHardcore ? { str: 0, dex: 0, vit: 1, ene: 0 } : { str: 0, dex: 0, vit: 0.65, ene: 0.35 };
    }
  }

  // 组合专属化学反应要点（主修+副修对四维属性的特殊放大）
  const comboSynergyNotes = [];
  if (pri === 'valkyrie_ranger') {
    comboSynergyNotes.push('🏹 主修游侠敏捷特权：每点额外敏额外转化 +1.6% 远程ED 与 +0.35% 穿刺率（面板 183 敏达成裸装 100% 满穿刺）。');
  } else if (sec === 'valkyrie_ranger') {
    comboSynergyNotes.push('🏹 副修游侠支援：常驻赠送 +25% 投射穿刺与 18% 无硬直侧闪，配合敏捷暴击进一步放大清场效率。');
  }
  if (pri === 'primal_druid' || sec === 'primal_druid' || (sec === 'zealot_penitent' && dS === 'A')) {
    const oakVal = pri === 'primal_druid' ? 35 : (sec === 'primal_druid' ? (dS === 'A' ? 20 : 15) : 0);
    const banVal = (sec === 'zealot_penitent' && dS === 'A') ? 12 : 0;
    comboSynergyNotes.push(`❤ 生命乘区联动：当前主副组合提供 +${oakVal + banVal}% 最大生命光环/战旗，与副手《战争召唤 CTA》双层独立乘算放大每 1 点体力！`);
  }
  if (pri === 'holy_crusader' || (sec === 'holy_crusader' && dS === 'A')) {
    comboSynergyNotes.push('🛡 圣盾满格挡&抗性上限：神圣格挡大幅降低 75% 满格挡所需敏捷；副修圣教 A 倾向第 2 槽点满 12 级整除解锁 +3% 四系最大抗性上限。');
  }
  if (!isMartial) {
    comboSynergyNotes.push('🔮 纯法系四维铁律：力量仅作穿装与 156 减伤基石（0 法伤加成）；精力每点提供 +1.0% 桶2法系加法增伤并支撑 120 精冥思护盾。');
  } else {
    comboSynergyNotes.push('⚔ 武学武器四维铁律：力量每点 +0.9% 武器ED，敏捷提供暴击/格挡或最高 22% 无盾身法闪避（对穿透法术亦按 65% 生效）。');
  }

  // 副专精 24 点精确槽位目标 (每个槽 <= 12，总和严格 === 24)
  let secTargets = [8, 4, 9, 3];
  let secRationale = '';
  if (sec === 'storm_sorcery') {
    if (dS === 'A') { secTargets = [9, 0, 12, 3]; secRationale = '拉满第3槽(-15%敌抗穿透) + 9级第1槽(+18%FCR/+32%回蓝) + 3级感电雷环(含显化共Lv.6)'; }
    else { secTargets = [4, 5, 12, 3]; secRationale = '拉满第3槽(-14%穿抗/+16%暴击) + 5级冰火抗物免(18点再+6%物免) + 4级双速 + 3级霜火环'; }
  } else if (sec === 'necrotic_artifice') {
    if (dS === 'A') {
      const summonBias = isTrapRanged || pri === 'primal_druid' || pri === 'necrotic_artifice';
      secTargets = summonBias ? [12, 5, 4, 3] : [4, 7, 10, 3];
      secRationale = summonBias
        ? '拉满第1槽(+54%统御，18点显化再+22%) + 5级白骨物免 + 4级穿抗撕裂 + 3级纯魔骨刺回血'
        : '10级第3槽(-11%穿抗/+20%撕裂) + 7级白骨物免(+6%物免/+15%毒抗) + 4级统御 + 3级骨刺回血';
    } else {
      secTargets = [6, 3, 12, 3];
      secRationale = '拉满第3槽(-16%穿抗/+29%撕裂断疗) + 6级跨界急速统御 + 3级毒抗生命 + 3级疫爆降抗';
    }
  } else if (sec === 'horadric_arcanist') {
    if (dS === 'A') { secTargets = [8, 4, 9, 3]; secRationale = '9级奥术超频(+18%) + 8级攻施双速(+13%FCR/IAS) + 4级全抗谐振 + 3级星阵缓速回蓝'; }
    else { secTargets = [7, 3, 11, 3]; secRationale = '11级超频穿抗(+24%超频/-10%穿抗，18点再-5%) + 7级施法暴击 + 3级全抗 + 3级奇点破抗'; }
  } else if (sec === 'zealot_penitent') {
    if (dS === 'A') { secTargets = [7, 9, 5, 3]; secRationale = '9级战吼体魄(+底血/防御/物免，18点战旗再+12%总生命/+6%物免/-10%挫志) + 7级攻速吸血 + 5级碎颅物穿 + 3级铁壁双疗'; }
    else { secTargets = [8, 3, 10, 3]; secRationale = '10级碎颅重创(+14%CB/+20%撕裂) + 8级狂战攻速吸血(+17%IAS/+4%吸血) + 3级沸血 + 3级裂甲禁疗'; }
  } else if (sec === 'holy_crusader') {
    if (dS === 'A') { secTargets = [4, 12, 5, 3]; secRationale = '第2槽点满12级(+24%全抗 + 12÷4整除满档+3%最大抗上限) + 5级圣盾格挡(18点再+6%格挡/+5%物免) + 4级FCR/ED + 3级圣光双疗'; }
    else {
      secTargets = isMartial ? [11, 3, 7, 3] : [4, 5, 12, 3];
      secRationale = isMartial
        ? '11级狂热征伐(+83%ED/+18%IAS，18点再+45%ED/+14%IAS) + 7级穿抗暴击 + 3级全抗CB + 3级审判天雷'
        : '拉满第3槽(-14%穿抗/+12%暴击) + 5级全抗CB + 4级征伐提速 + 3级审判天雷降抗';
    }
  } else if (sec === 'shadow_assassin') {
    if (dS === 'A') { secTargets = [5, 6, 10, 3]; secRationale = '10级机关共鸣(+20%共鸣/-9%穿抗，18点双雷塔再+18%) + 6级影散(+6%物免) + 5级双速高跑 + 3级诡雷连爆'; }
    else { secTargets = [6, 4, 11, 3]; secRationale = '11级致命弱点(+16%暴击/+24%撕裂，18点影分身再+8%暴击) + 6级极速高跑 + 4级影散物免 + 3级龙爪碎骨'; }
  } else if (sec === 'valkyrie_ranger') {
    if (dS === 'A') { secTargets = [8, 2, 11, 3]; secRationale = '11级致命狙杀(+15%暴击/+55%ED) + 8级极速穿刺(+14%IAS/+18%穿刺) + 2级侧闪高跑 + 3级穿云齐射'; }
    else { secTargets = [8, 2, 11, 3]; secRationale = '11级感电弱点(-13%穿抗/+12%暴击，18点再-6%穿抗) + 8级双速穿刺 + 2级侧闪电抗 + 3级裂变雷链'; }
  } else if (sec === 'primal_druid') {
    if (dS === 'A') { secTargets = [6, 8, 7, 3]; secRationale = '8级橡木生机(+104底血，18点橡木飓风环升至+20%最大生命乘区) + 7级冰火抗物免 + 6级施法统御 + 3级冰暴回血'; }
    else { secTargets = [8, 5, 8, 3]; secRationale = '8级荒野狼群(+36%统御/+10%IAS，18点双狂狼再+24%统御) + 8级野性撕裂(+10%CB/+16%撕裂) + 5级护主厚血 + 3级狂狼扑杀'; }
  }

  const aoeIdx = dA === 'B' ? 4 : 2;
  const sinIdx = dA === 'B' ? 5 : 3;
  const priTargets = [20, 20, 0, 0, 0, 0];
  priTargets[aoeIdx] = 20;
  priTargets[sinIdx] = 20;

  return {
    pri,
    sec,
    doc: dA,
    secDoc: dS,
    isMartial,
    isTrapRanged,
    isDualAoe,
    hasElemOverloadLive,
    archetypeTitle,
    strTarget,
    dexTarget,
    eneTarget,
    strTargetLabel,
    dexTargetLabel,
    vitTargetLabel,
    eneTargetLabel,
    strReason,
    dexReason,
    vitReason,
    eneReason,
    excessSplit,
    comboSynergyNotes,
    aoeIdx,
    sinIdx,
    priTargets,
    secTargets,
    secRationale,
    priNodeLabels: [
      { idx: 0, role: '主·机制I', name: util0Sk.name, target: 20 },
      { idx: 1, role: '主·机制II', name: util1Sk.name, target: 20 },
      { idx: aoeIdx, role: `主·${dA}${isDualAoe ? '高频范围' : '群攻'}`, name: aoeSk.name, target: 20 },
      { idx: sinIdx, role: `主·${dA}${isDualAoe ? '范围阵' : '攻坚'}`, name: sinSk.name, target: 20 }
    ],
    secNodeLabels: secSkills.map((sk, idx) => ({
      idx,
      isCross: Boolean(sk.isActiveCross),
      name: sk.name.replace('★跨界技：', '★'),
      target: secTargets[idx] || 0
    })),
    shortSummary: `力${strTargetLabel.replace('面板 ', '')} · 敏${dexTargetLabel.replace('面板 ', '')} · 精${eneTargetLabel.replace('面板 ', '')} · 余灌体`
  };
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
    dynamicGambit: gambitChain,
    allocPlan: buildDualMasteryAllocationPlan(pri, sec, doc, secDoc)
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
    if (!sl) return { str: 0, dex: 0, vit: 0, ene: 0, doctrine: 'A', secDoctrine: 'A', branchChoice: 'none', secMode: 'dual_class', secInhChoiceId: null, priSkills: [0, 0, 0, 0, 0, 0], secSkills: [0, 0, 0, 0], respecTokens: 3 };
    if (!sl.charBuild) {
      const lvl = sl.level || 85;
      if (lvl <= 5) {
        sl.charBuild = { str: 0, dex: 0, vit: 0, ene: 0, doctrine: 'A', secDoctrine: 'A', branchChoice: 'none', secMode: 'dual_class', secInhChoiceId: null, priSkills: [0, 0, 0, 0, 0, 0], secSkills: [0, 0, 0, 0], respecTokens: 3 };
      } else {
        const totalSt = Math.max(0, (lvl - 1) * 5 + 5 - 25);
        const sStr = Math.min(95, Math.floor(totalSt * 0.24));
        const sDex = (sl.primaryMastery === 'valkyrie_ranger' || sl.primaryMastery === 'holy_crusader' || sl.primaryMastery === 'shadow_assassin')
          ? Math.min(70, Math.floor(totalSt * 0.18))
          : Math.min(35, Math.floor(totalSt * 0.08));
        const sEne = sl.primaryMastery === 'zealot_penitent' ? 0 : Math.min(35, Math.floor(totalSt * 0.08));
        const sVit = Math.max(0, totalSt - sStr - sDex - sEne);

        const totalSk = Math.max(0, (lvl - 1) + 1 - 4);
        const p2 = Math.min(20, Math.floor(totalSk * 0.30));
        const p3 = Math.min(15, Math.floor(totalSk * 0.24));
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
    const priPlugV2 = getMasteryPluginV2(sl.primaryMastery || 'storm_sorcery');
    const secPlugV2 = getMasteryPluginV2(sl.secondaryMastery || 'horadric_arcanist');
    if (!priPlugV2.doctrines[sl.charBuild.doctrine]) sl.charBuild.doctrine = 'A';
    if (!secPlugV2.secDoctrines[sl.charBuild.secDoctrine]) sl.charBuild.secDoctrine = 'A';
    if (!Array.isArray(sl.charBuild.priSkills)) sl.charBuild.priSkills = [0, 0, 0, 0, 0, 0];
    if (!Array.isArray(sl.charBuild.secSkills)) sl.charBuild.secSkills = [0, 0, 0, 0];
    while (sl.charBuild.priSkills.length < 6) sl.charBuild.priSkills.push(0);
    while (sl.charBuild.secSkills.length < 4) sl.charBuild.secSkills.push(0);
    for (let i = 0; i < 6; i++) {
      const v = Number(sl.charBuild.priSkills[i]);
      const slotCap = (i === 3 || i === 5) ? 15 : 20;
      sl.charBuild.priSkills[i] = Number.isFinite(v) ? Math.max(0, Math.min(slotCap, Math.floor(v))) : 0;
    }
    if (sl.charBuild.branchChoice !== 'L' && sl.charBuild.branchChoice !== 'R') sl.charBuild.branchChoice = 'none';
    if (sl.charBuild.secMode !== 'class_expertise') sl.charBuild.secMode = 'dual_class';
    if (typeof sl.charBuild.secInhChoiceId !== 'string') sl.charBuild.secInhChoiceId = null;
    // v61 路线互斥防误点无损退点保护：主专精处于路线 A 时严禁驻留路线 B 专属槽 [4,5] 点数（反之处于路线 B 时自动无损退回 [2,3] 点数至可用技能池；若退回后已投点归零则同步自动解除路线定契锁！）
    if (sl.charBuild.doctrine === 'B') {
      sl.charBuild.priSkills[2] = 0;
      sl.charBuild.priSkills[3] = 0;
    } else if (sl.charBuild.doctrine === 'A') {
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
    syncSlotCharBuildV2(sl);
    if (sl.charBuild.doctrine === 'C' && sl.charBuildV2?.priRanks) {
      const dC = priPlugV2.doctrines.C;
      if (dC?.slots?.single?.id && Number(sl.charBuildV2.priRanks[dC.slots.single.id]) > 15) {
        sl.charBuildV2.priRanks[dC.slots.single.id] = 15;
      }
    }
    if (computeHostSlotPrimaryHardSumV4(sl) < 10) sl.charBuild.branchChoice = 'none';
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
    // Count extra skill ranks allocated on dynamic C+ routes in `charBuildV2.priRanks`
    let extraRouteSpent = 0;
    const priPlugHere = getMasteryPluginV2(sl?.primaryMastery || 'storm_sorcery');
    const rkMapV2 = sl?.charBuildV2?.priRanks || {};
    for (const [dCode, dSpec] of Object.entries(priPlugHere.doctrines)) {
      if (dCode === 'A' || dCode === 'B') continue;
      extraRouteSpent += Math.max(0, Number(rkMapV2[dSpec.slots.aoe.id]) || 0);
      extraRouteSpent += Math.max(0, Number(rkMapV2[dSpec.slots.single.id]) || 0);
    }
    const spentSkill = (b.priSkills || []).reduce((a, x) => a + x, 0) + (b.secSkills || []).reduce((a, x) => a + x, 0) + extraRouteSpent;
    const unspentSkill = Math.max(0, totalSkillEarned - spentSkill);
    return { totalStatEarned, spentStat, unspentStat, totalSkillEarned, spentSkill, unspentSkill };
  },


  // v57：八大主专精 × A/B 双流派伤害属性构成（物理 / 元素 / 纯魔法 / 混伤）、双范围轮转标记与配装吃词缀指南
  ROUTE_DAMAGE_GUIDE: {
    storm_sorcery: {
      A: { dmgTag: '⚡ 纯闪电魔法', cls: 'border-sky-500/70 bg-sky-950/85 text-sky-200', pattern: '范围 + 单体穿刺', isDualAoe: false,
           scaling: '吃：+技能等级 · FCR施法档(117/194%) · -%敌电抗/信念/降抗 · ★元素超载(×1.32) ｜ 不吃武器白字/ED' },
      B: { dmgTag: '❄️🔥 冰+火双系元素', cls: 'border-cyan-400/75 bg-indigo-950/85 text-cyan-200', pattern: '★双范围法术轮转', isDualAoe: true,
           scaling: '吃：+技能等级 · FCR施法档(63/105%) · -%敌冰/火抗 · ★元素超载(×1.32) ｜ 冰封球控场+3.4s九天陨石火海互补破单系免疫' }
    },
    necrotic_artifice: {
      A: { dmgTag: '✦ 纯魔法 + ⚔铁魔物理', cls: 'border-slate-400/75 bg-slate-900/90 text-slate-100', pattern: '范围贯射 + 单体追猎', isDualAoe: false,
           scaling: '吃：+技能等级 · FCR施法档 · 构装共鸣/统御 · ★元素超载(×1.32) ｜ 白骨纯魔极少天敌免疫，额外附尸爆混伤' },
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
           scaling: '吃：+技能等级 · 75/125%FCR施法档 · -%敌抗(自带信念光环) · ★元素超载(×1.32) ｜ 中场纯魔力场不吃武器白字' },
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
           scaling: '吃：+技能等级 · FCR施法档(68/99%) · -%敌冰/火/物抗 · 召唤兽群统御% · ★元素超载(×1.32) ｜ 3.6s火山地裂+高频龙卷风群' },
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
    const pts = Math.max(0, Math.min(24, Math.floor(secTotal || 0)));
    const priDocV2 = getPrimaryDoctrineV2(pri || 'storm_sorcery', doc || 'A');
    const secDocV2 = getSecondaryDoctrineV2(sec || 'horadric_arcanist', secDoc || 'A');

    // Dominant primary element (respecting live conversion keystone jewel if inspecting active slot)
    const activeSlHere = (typeof ChronicleRuntime !== 'undefined' && ChronicleRuntime.initialized) ? ChronicleRuntime.getActiveSlot() : null;
    const isInspectingLiveSlot = Boolean(activeSlHere && activeSlHere.primaryMastery === pri);
    const liveConv = isInspectingLiveSlot && typeof getEquippedConversionElem === 'function' ? getEquippedConversionElem() : null;
    const isConvertiblePri = pri === 'zealot_penitent' || pri === 'shadow_assassin' || pri === 'holy_crusader' || pri === 'valkyrie_ranger' || (pri === 'primal_druid' && doc === 'B');

    let domPriElem = 'light';
    let bestW = -1;
    for (const [el, w] of Object.entries(priDocV2.slots.single.baseDamageWeights)) {
      if ((w || 0) > bestW) {
        bestW = w || 0;
        domPriElem = el;
      }
    }
    if (liveConv && isConvertiblePri) domPriElem = liveConv;

    const priElems = [domPriElem];
    const primarySecElem = secDocV2.conversionElement;
    const secElems = [primarySecElem];
    const isSameType = domPriElem === primarySecElem;
    const sharedElems = isSameType ? [domPriElem] : [];
    const elemToLabel = (arr) => arr.map(e => this.ELEMENT_NAMES_CN[e] || e).join('/');

    // Core-Sim v2 Four-Bucket Firewall: single capped Sub-Mastery More slot (1.00x -> 1.30x) & 6-pt 25%->30% Native Conversion
    // Zero artificial FCR/IAS, DR, Keystone Synergy, or extra 34.4% hit subsidies!
    const skillMult = calcSubMasteryMoreMultiplier(pts);
    const conversionAlpha = calcSubMasteryConversionAlpha(pts);
    const conversionPct = Number((conversionAlpha * 100).toFixed(1));
    const keystoneInfo = resolveKeystoneForTagsV2(
      pri || 'storm_sorcery',
      sec || 'horadric_arcanist',
      priDocV2.slots.single.archetypeTag,
      secDocV2.infusionTag,
      pts
    );

    if (isSameType) {
      return {
        mode: 'same_type',
        isSameType: true,
        priElems,
        secElems,
        sharedElems,
        primarySecElem,
        conversionElem: primarySecElem,
        conversionAlpha,
        conversionPct,
        keystoneTitle: keystoneInfo.displayTitle,
        keystoneMatrixKey: keystoneInfo.matrixKey,
        sharedLabel: elemToLabel(sharedElems),
        priLabel: elemToLabel(priElems),
        secLabel: elemToLabel(secElems),
        pts,
        skillMult,
        skillBonusPct: Number(((skillMult - 1) * 100).toFixed(1)),
        pierceBonus: 0,
        cbBonus: 0,
        edBonus: 0,
        fcrIasBonus: 0,
        drBonus: 0,
        ksSynBonus: 0,
        crossStrikeRatio: 0,
        crossStrikePct: 0,
        title: `★ 同系纯度共鸣 (${elemToLabel(sharedElems)})`,
        badgeCls: 'border-amber-400/80 bg-amber-950/85 text-amber-200',
        summary: `纵向单系纯度 100%：副修深度独立乘区 +${((skillMult - 1) * 100).toFixed(1)}% (满24点封顶+30%) · 主副单系增伤与单系穿抗 100% 同频聚焦 · 6点基石${keystoneInfo.displayTitle}`,
        balanceRule: 'Core-Sim v2 四桶法则：同系保持 100% 单系纯度吃满全身单系穿抗与增伤，在 0 抗或已破免首领攻坚中拥有最高理论上限'
      };
    }

    return {
      mode: 'cross_type',
      isSameType: false,
      priElems,
      secElems,
      sharedElems: [],
      primarySecElem,
      conversionElem: primarySecElem,
      conversionAlpha,
      conversionPct,
      keystoneTitle: keystoneInfo.displayTitle,
      keystoneMatrixKey: keystoneInfo.matrixKey,
      sharedLabel: `${elemToLabel(priElems)} → ${elemToLabel(secElems)}`,
      priLabel: elemToLabel(priElems),
      secLabel: elemToLabel(secElems),
      pts,
      skillMult,
      skillBonusPct: Number(((skillMult - 1) * 100).toFixed(1)),
      pierceBonus: 0,
      cbBonus: 0,
      edBonus: 0,
      fcrIasBonus: 0,
      drBonus: 0,
      ksSynBonus: 0,
      crossStrikeRatio: 0,
      crossStrikePct: 0,
      title: `❖ 异系原生转伤 (${elemToLabel(priElems)} → ${elemToLabel(secElems)})`,
      badgeCls: 'border-teal-400/80 bg-teal-950/85 text-teal-200',
      summary: pts >= 6
        ? `6点基石已开启原生转系：主攻 ${conversionPct}% 基础伤害转化为 ${this.ELEMENT_NAMES_CN[primarySecElem] || primarySecElem}（按各自单系穿抗独立结算，零双吃） · 副修深度乘区 +${((skillMult - 1) * 100).toFixed(1)}% · 基石${keystoneInfo.displayTitle}`
        : `未满6点暂未开启转系（当前 ${pts}/6 点）：满 6 点解锁 25%→30% 主攻伤害转 ${this.ELEMENT_NAMES_CN[primarySecElem] || primarySecElem} + ${keystoneInfo.displayTitle}`,
      balanceRule: 'Core-Sim v2 四桶法则：取消人工异系双速/减伤/谐振补贴，由 6 点基石 25%～30% 原生转系 + 分系独立穿抗自然破除地狱单系百抗免疫'
    };
  },

  getSynergyProfileForSlot(sl) {
    const pri = sl?.primaryMastery || 'storm_sorcery';
    const sec = sl?.secondaryMastery || 'horadric_arcanist';
    const b = this.ensureBuild(sl);
    const doc = b.doctrine || 'A';
    const secDoc = b.secDoctrine || 'A';
    const secTotal = Math.min(24, Math.max(0, (b.secSkills || []).reduce((s, x) => s + (x || 0), 0)));
    const pTbl = this.PRI_DOCTRINE_SYNERGY[pri];
    const v2PriDoc = getPrimaryDoctrineV2(pri, doc);
    const pRow = (pTbl && pTbl[doc])
      ? pTbl[doc]
      : [
          v2PriDoc.synergy.mainSelfPerHardPt,
          v2PriDoc.synergy.siblingMainPerHardPt,
          v2PriDoc.synergy.mainSelfPerHardPt,
          v2PriDoc.synergy.siblingMainPerHardPt,
          0.01,
          v2PriDoc.name,
        ];
    const sSpec = getSecondaryDoctrineSpec(sec, secDoc === 'B' ? 'B' : 'A');
    const v2SecDoc = getSecondaryDoctrineV2(sec, secDoc);
    const sRow = sSpec?.syn || this.SEC_PASSIVE_SYNERGY[sec] || [0.01, 0.01, v2SecDoc.title];
    const resProf = this.getDualMasteryResonanceProfile(pri, sec, doc, secDoc, secTotal);
    return {
      pri, sec, doc, secDoc,
      aoePerLvl: pRow[0], sinToAoe: pRow[1], sinPerLvl: pRow[2], aoeToSin: pRow[3], crossPerLvl: pRow[4],
      util0ToMain: v2PriDoc?.synergy?.wardPerHardPt ?? 0.008,
      util1ToMain: v2PriDoc?.synergy?.corePerHardPt ?? 0.011,
      mainToUtil1: 0.012,
      biasTag: pRow[5], secAoePerPt: sRow[0], secSinPerPt: sRow[1], secBiasTag: sRow[2],
      resonance: resProf
    };
  },

  // 计算本分支核心机制技 (槽位1) 受本路线两项主攻基础投入点反哺的协同倍率 (+1.2%/级 + 槽位0 +0.8%/级，仅计基础硬点数！)
  calcUtilityCoreSynergyMultiplier(sl) {
    const b = this.ensureBuild(sl);
    const [r0, , r2, r3, r4, r5] = b.priSkills || [0, 0, 0, 0, 0, 0];
    let mainHardPts = 0;
    if (b.doctrine === 'A') {
      mainHardPts = (r2 || 0) + (r3 || 0);
    } else if (b.doctrine === 'B') {
      mainHardPts = (r4 || 0) + (r5 || 0);
    } else {
      syncSlotCharBuildV2(sl);
      const v2Doc = getPrimaryDoctrineV2(sl?.primaryMastery || 'storm_sorcery', b.doctrine || 'A');
      mainHardPts =
        Math.max(0, Number(sl?.charBuildV2?.priRanks?.[v2Doc.slots.aoe.id]) || 0) +
        Math.max(0, Number(sl?.charBuildV2?.priRanks?.[v2Doc.slots.single.id]) || 0);
    }
    return 1 + (r0 || 0) * 0.008 + mainHardPts * 0.012;
  },

  // Core-Sim v2 Bucket 3 Slot 1: Pure Primary Hard-Point Tree Synergy (eliminates double-dipped secondary multipliers!)
  calcPrimarySkillMultiplier(sl, skillKind, includeKeystoneDisplay = false) {
    const b = this.ensureBuild(sl);
    const prof = this.getSynergyProfileForSlot(sl);
    const [r0, r1, r2, r3, r4, r5] = b.priSkills || [0, 0, 0, 0, 0, 0];
    const secTotal = Math.min(24, Math.max(0, (b.secSkills || []).reduce((s, x) => s + (x || 0), 0)));
    let activeAoeRk = 0;
    let activeSinRk = 0;
    if (prof.doc === 'A') {
      activeAoeRk = r2 || 0;
      activeSinRk = r3 || 0;
    } else if (prof.doc === 'B') {
      activeAoeRk = r4 || 0;
      activeSinRk = r5 || 0;
    } else {
      syncSlotCharBuildV2(sl);
      const v2Doc = getPrimaryDoctrineV2(prof.pri, prof.doc);
      activeAoeRk = Math.max(0, Number(sl?.charBuildV2?.priRanks?.[v2Doc.slots.aoe.id]) || 0);
      activeSinRk = Math.max(0, Number(sl?.charBuildV2?.priRanks?.[v2Doc.slots.single.id]) || 0);
    }
    const utilHardSyn = (r0 || 0) * prof.util0ToMain + (r1 || 0) * prof.util1ToMain;
    const subMoreForDisplay = includeKeystoneDisplay ? calcSubMasteryMoreMultiplier(secTotal) : 1.0;
    if (skillKind === 'chain_light') {
      const rawM = (1 + activeAoeRk * prof.aoePerLvl) * (1 + activeSinRk * prof.sinToAoe + utilHardSyn) * subMoreForDisplay;
      return Number.isFinite(rawM) ? Math.min(18.0, Math.max(1.0, rawM)) : 1.0;
    }
    if (skillKind === 'light_bolt') {
      const rawM = (1 + activeSinRk * prof.sinPerLvl) * (1 + activeAoeRk * prof.aoeToSin + utilHardSyn) * subMoreForDisplay;
      return Number.isFinite(rawM) ? Math.min(18.0, Math.max(1.0, rawM)) : 1.0;
    }
    return 1.0;
  },

  switchBranchChoice(branchCode: string) {
    const hasCr = typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0));
    if (!hasCr) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const b = this.ensureBuild(sl);
    const priSum = computeHostSlotPrimaryHardSumV4(sl);
    if (priSum < 10) {
      showToast(`主专精累计投入满 10 点基础技能后解锁分支形态（当前 ${priSum}/10 点）`, 'info');
      return;
    }
    const next = branchCode === 'R' ? 'R' : branchCode === 'L' ? 'L' : 'none';
    if (b.branchChoice === next) return;
    b.branchChoice = next;
    if (typeof StageBridge !== 'undefined') StageBridge.smoothHeroX = null;
    const mCode = resolveMasteryCodeForHostSlotV4(sl);
    const prof = next !== 'none' ? getMasteryDualBranchSpecsV4(mCode)[next] : null;
    SoundFx.cubeTransmute();
    ChronicleRuntime.syncLedgerScopesAndSave();
    if (prof) {
      pushLog(`✦ 分支形态切换：【${sl.heroName}】已切换为【${prof.icon} ${prof.titleZh}】（${prof.rhythmTagZh}）！`, 'text-amber-300 font-bold');
      showToast(`已切换分支形态为【${prof.icon} ${prof.titleZh}】`, 'gold');
    }
    renderAll();
  },

  switchSecondaryMode(mode: string) {
    const hasCr = typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0));
    if (!hasCr) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const b = this.ensureBuild(sl);
    const secSpent = (b.secSkills || []).reduce((a: number, x: number) => a + (x || 0), 0);
    const next = mode === 'class_expertise' ? 'class_expertise' : 'dual_class';
    if (b.secMode === next) return;
    if (secSpent > 0) {
      showToast(`🔒 副专精已投入 ${secSpent} 点技能，无法直接切换兼修/本职精研模式；请先点击右上【✦ 洗点】！`, 'warn');
      return;
    }
    b.secMode = next;
    b.secInhChoiceId = null;
    if (next === 'dual_class' && (!sl.secondaryMastery || sl.secondaryMastery === sl.primaryMastery)) {
      sl.secondaryMastery = sl.primaryMastery === 'horadric_arcanist' ? 'storm_sorcery' : 'horadric_arcanist';
    }
    SoundFx.cubeTransmute();
    ChronicleRuntime.syncLedgerScopesAndSave();
    showToast(next === 'class_expertise' ? '已切换为【本职精研】（单职业纯粹宗师深化）' : '已切换为【双职兼修】（35% 跨职业契印协同）', 'gold');
    renderAll();
  },

  switchSecondaryClassInGame(secMasteryKey: string) {
    const hasCr = typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0));
    if (!hasCr) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore || !secMasteryKey || secMasteryKey === sl.primaryMastery) return;
    const b = this.ensureBuild(sl);
    const secSpent = (b.secSkills || []).reduce((a: number, x: number) => a + (x || 0), 0);
    if (secSpent > 0) {
      showToast(`🔒 副专精已投入 ${secSpent} 点技能，请先【✦ 洗点】后再改选副修职业`, 'warn');
      return;
    }
    if (!getMasteryPluginV2(secMasteryKey)) return;
    b.secMode = 'dual_class';
    sl.secondaryMastery = secMasteryKey;
    b.secDoctrine = 'A';
    b.secInhChoiceId = null;
    syncSlotCharBuildV2(sl);
    SoundFx.cubeTransmute();
    ChronicleRuntime.syncLedgerScopesAndSave();
    showToast(`已改选副修职业为【${getMasteryPluginV2(secMasteryKey).name}】`, 'gold');
    renderAll();
  },

  switchSecondaryInheritance(choiceId: string) {
    const hasCr = typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0));
    if (!hasCr || !choiceId) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const b = this.ensureBuild(sl);
    const secDoc = b.secMode === 'class_expertise'
      ? getClassExpertiseViewV4(sl.primaryMastery, b.doctrine || 'A', choiceId)
      : getSecondaryDoctrineV2(sl.secondaryMastery, b.secDoctrine || 'A', choiceId);
    const found = secDoc.inheritanceChoices?.find((x) => x.id === choiceId);
    if (!found) return;
    b.secInhChoiceId = found.id;
    SoundFx.socketClink();
    ChronicleRuntime.syncLedgerScopesAndSave();
    showToast(`已选定传承秘技：【传承·${found.label}】`, 'gold');
    renderAll();
  },

  switchSecDoctrine(secDocCode) {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const b = this.ensureBuild(sl);
    const secPlugV2 = getMasteryPluginV2(sl.secondaryMastery || 'horadric_arcanist');
    const next = (secDocCode && secPlugV2.secDoctrines[secDocCode]) ? secDocCode : 'A';
    if (b.secDoctrine === next) return;
    const secSpentNow = (b.secSkills || []).reduce((a, x) => a + (x || 0), 0);
    if (secSpentNow > 0) {
      const curV2 = getSecondaryDoctrineV2(sl.secondaryMastery, b.secDoctrine || 'A');
      SoundFx.socketClink();
      showToast(`🔒 副专精已投入 ${secSpentNow} 点技能，支援倾向已定契锁定为【${curV2.title}】！请先点击右上角【✦ 洗点】退回技能点后再改选倾向`, 'warn');
      return;
    }
    b.secDoctrine = next;
    syncSlotCharBuildV2(sl);
    const sSpecV2 = getSecondaryDoctrineV2(sl.secondaryMastery, next);
    const sSpec = { title: sSpecV2.title, manifestTitle: sSpecV2.manifestation.title };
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
    const hasCr = typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0));
    if (!hasCr) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return;
    const b = this.ensureBuild(sl);
    const priPlugV2 = getMasteryPluginV2(sl.primaryMastery || 'storm_sorcery');
    const next = (docCode && priPlugV2.doctrines[docCode]) ? docCode : 'A';
    if (b.doctrine === next) {
      if (typeof ChronicleRuntime.ensureRouteDefaultWeaponEquipped === 'function') {
        const rearmed = ChronicleRuntime.ensureRouteDefaultWeaponEquipped(next, false);
        if (rearmed.changed) renderAll();
      }
      return;
    }
    const poolsNow = this.getPointPools(sl);
    const secSpentNow = (b.secSkills || []).reduce((a, x) => a + (x || 0), 0);
    const priSpentNow = Math.max(0, poolsNow.spentSkill - secSpentNow);
    if (priSpentNow > 0) {
      const curPriSpecV2 = getPrimaryDoctrineV2(sl.primaryMastery, b.doctrine || 'A');
      SoundFx.socketClink();
      showToast(`🔒 主专精已投入 ${priSpentNow} 点技能，流派路线已定契锁定为【${curPriSpecV2.name}】！请先点击右上角【✦ 洗点】退回技能点后再改选路线`, 'warn');
      return;
    }
    b.doctrine = next;
    syncSlotCharBuildV2(sl);
    if (typeof StageBridge !== 'undefined') StageBridge.smoothHeroX = null;
    if (!(sl.primaryMastery === 'holy_crusader' && next === 'A')) ChronicleRuntime.orbitingHammers = 0;
    if (!(sl.primaryMastery === 'shadow_assassin' && next === 'A')) { ChronicleRuntime.activeSentries = 0; ChronicleRuntime.trapOverloadCharges = 0; }
    if (!(sl.primaryMastery === 'shadow_assassin' && next === 'B')) { ChronicleRuntime.martialCharges = 0; if (Game.combat) Game.combat.shadowFadeTicks = 0; }
    if (!(sl.primaryMastery === 'primal_druid' && next === 'A') && Game.combat) Game.combat.hurricaneArmorTicks = 0;
    if (!(sl.primaryMastery === 'primal_druid' && next === 'B') && Game.combat) Game.combat.feralRageTicks = 0;
    if (Game.combat) { Game.combat.dualAoeTacticalCd = 0; Game.combat.dualAoeZoneTicks = 0; Game.combat.dualAoeZoneDmg = 0; }
    let wepNote = '';
    if (typeof ChronicleRuntime.ensureRouteDefaultWeaponEquipped === 'function') {
      const eqRes = ChronicleRuntime.ensureRouteDefaultWeaponEquipped(next, true);
      if (eqRes.changed && eqRes.weaponName) wepNote = ` · 已配装【${eqRes.weaponName}】`;
    }
    if (Game.combat && Game.combat.hero) {
      Game.combat.hero.totalF = calcMasteryActionFrames(Game.combat.hero.skillKind || 'chain_light', getHeroAggregatedStats());
      Game.combat.hero.actionF = Math.max(1, Math.floor(Game.combat.hero.totalF * 0.45));
    }
    const v2DocSpec = getPrimaryDoctrineV2(sl.primaryMastery, next);
    const docSpec = { title: v2DocSpec.name, tag: `路线${next}` };
    SoundFx.cubeTransmute();
    if (ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    pushLog(`⚔ 流派路线切换：【${sl.heroName}】已切换至【${docSpec ? docSpec.title : next}】(${docSpec ? docSpec.tag : ''}${wepNote})！`, 'text-amber-300 font-bold');
    showToast(`已切换主专精流派为【${docSpec ? docSpec.title : next}】${wepNote}`, 'gold');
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
    ChronicleRuntime.v4Session?.syncFromShellSlot?.(sl);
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

  smartAllocateCurrentCombo(opts: any = {}) {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return { addedStat: 0, addedSkill: 0 };
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return { addedStat: 0, addedSkill: 0 };
    const b = this.ensureBuild(sl);
    const applyStats = opts.applyStats !== false;
    const applySkills = opts.applySkills !== false;

    // 若主/副修当前尚未投点（0点未定契状态），允许从圣典第3页一键带入正在检视的 A/B 路线
    const priSpentBefore = (b.priSkills || []).reduce((s, v) => s + (v || 0), 0);
    const secSpentBefore = (b.secSkills || []).reduce((s, v) => s + (v || 0), 0);
    let routeLockWarn = '';
    if (opts.targetDoc && (opts.targetDoc === 'A' || opts.targetDoc === 'B') && b.doctrine !== opts.targetDoc) {
      if (priSpentBefore === 0) {
        b.doctrine = opts.targetDoc;
        if (Game.combat) { Game.combat.dualAoeTacticalCd = 0; Game.combat.dualAoeZoneTicks = 0; Game.combat.dualAoeZoneDmg = 0; }
        if (typeof ChronicleRuntime.ensureRouteDefaultWeaponEquipped === 'function') {
          ChronicleRuntime.ensureRouteDefaultWeaponEquipped(b.doctrine, true);
        }
      } else {
        routeLockWarn = `（主修已定契路线${b.doctrine}，已按当前锁定路线配点；如需切路线请先洗点）`;
      }
    }
    if (opts.targetSecDoc && (opts.targetSecDoc === 'A' || opts.targetSecDoc === 'B') && b.secDoctrine !== opts.targetSecDoc) {
      if (secSpentBefore === 0) {
        b.secDoctrine = opts.targetSecDoc;
      } else if (!routeLockWarn) {
        routeLockWarn = `（副修已定契倾向${b.secDoctrine}，已按当前锁定倾向配点）`;
      }
    }

    const pools = this.getPointPools(sl);
    const availStat = applyStats ? pools.unspentStat : 0;
    const availSkill = applySkills ? pools.unspentSkill : 0;
    if (availStat <= 0 && availSkill <= 0) {
      showToast(
        applySkills
          ? '当前没有未分配的属性点或技能点（如需重配请先点击【✦ 洗点】退回点数后再一键套用）'
          : '当前没有未分配的属性点（如需重配四维请先点击【✦ 洗点】）',
        'info'
      );
      return { addedStat: 0, addedSkill: 0 };
    }

    // v85 修复 #5：先分配技能点（使副修圣堂第 3 槽格挡节点与 18 点显化立即入账），再按最新真实持盾反算 75% 满格挡敏捷与四维属性
    const preSkPlan = buildDualMasteryAllocationPlan(sl.primaryMastery, sl.secondaryMastery, b.doctrine || 'A', b.secDoctrine || 'A', sl);
    let addedPri = 0, addedSec = 0;
    const secSumBefore = (b.secSkills || []).reduce((s, v) => s + (v || 0), 0);
    if (availSkill > 0) {
      let remSk = availSkill;
      const aoeIdx = preSkPlan.aoeIdx;
      const sinIdx = preSkPlan.sinIdx;
      const [tS0, tS1, tS2, tS3] = preSkPlan.secTargets;
      const secPassiveOrder = [0, 1, 2].sort((i, j) => (preSkPlan.secTargets[j] || 0) - (preSkPlan.secTargets[i] || 0));

      const tryBump = (isSecTree: boolean, idx: number, targetRk: number) => {
        if (remSk <= 0) return;
        const arr = isSecTree ? b.secSkills : b.priSkills;
        const cur = arr[idx] || 0;
        const cap = isSecTree ? Math.min(12, targetRk) : Math.min(20, targetRk);
        if (cur >= cap) return;
        let allow = Math.min(remSk, cap - cur);
        if (isSecTree) {
          const curSecTot = (b.secSkills || []).reduce((s, v) => s + (v || 0), 0);
          allow = Math.min(allow, Math.max(0, 24 - curSecTot));
        }
        if (allow <= 0) return;
        arr[idx] = cur + allow;
        remSk -= allow;
        if (isSecTree) addedSec += allow;
        else addedPri += allow;
      };

      // 阶段 1：主修 4 个参战技能各开 1 级
      tryBump(false, aoeIdx, 1);
      tryBump(false, 0, 1);
      tryBump(false, 1, 1);
      tryBump(false, sinIdx, 1);

      // 阶段 2：副修优先凑满 6 点激活【一阶双职交汇基石 (1.12x)】
      if (tS3 > 0) tryBump(true, 3, 1);
      for (const pIdx of secPassiveOrder) {
        const curSecTot = (b.secSkills || []).reduce((s, v) => s + (v || 0), 0);
        if (curSecTot >= 6 || remSk <= 0) break;
        const roomTo6 = 6 - curSecTot;
        const curRk = b.secSkills[pIdx] || 0;
        tryBump(true, pIdx, Math.min(preSkPlan.secTargets[pIdx], curRk + roomTo6));
      }

      // 阶段 3：主修双主攻推进至中期成型并冲满 20+20
      tryBump(false, aoeIdx, 10);
      tryBump(false, sinIdx, 8);
      tryBump(false, 0, 3);
      tryBump(false, 1, 3);
      tryBump(false, aoeIdx, 20);
      tryBump(false, sinIdx, 20);

      // 阶段 4：副修冲刺 18 点【二阶战场显化】并补满 24 点黄金配比
      for (const pIdx of secPassiveOrder) {
        const curSecTot = (b.secSkills || []).reduce((s, v) => s + (v || 0), 0);
        if (curSecTot >= 18 || remSk <= 0) break;
        const need18 = 18 - curSecTot;
        tryBump(true, pIdx, Math.min(preSkPlan.secTargets[pIdx], (b.secSkills[pIdx] || 0) + need18));
      }
      tryBump(true, 3, Math.min(tS3, 2));
      for (const pIdx of secPassiveOrder) tryBump(true, pIdx, preSkPlan.secTargets[pIdx]);
      tryBump(true, 3, tS3);

      // 阶段 5：主修双机制槽补满 20+20 吃满 +38% 硬点互协与满级减抗/护盾
      tryBump(false, 1, 12);
      tryBump(false, 0, 12);
      tryBump(false, 1, 20);
      tryBump(false, 0, 20);
    }

    const plan = buildDualMasteryAllocationPlan(sl.primaryMastery, sl.secondaryMastery, b.doctrine || 'A', b.secDoctrine || 'A', sl);
    let addedStr = 0, addedDex = 0, addedVit = 0, addedEne = 0;
    if (availStat > 0) {
      const stNow = getHeroAggregatedStats();
      let curStr = stNow.total_strength || (25 + (b.str || 0));
      let curDex = stNow.total_dexterity || (25 + (b.dex || 0));
      let curVit = stNow.total_vitality || (30 + (b.vit || 0));
      let curEne = stNow.total_energy || (25 + (b.ene || 0));
      let rem = availStat;

      // 1) 开荒安全血线兜底（Lv.<72 时优先保证基础体力随等级平稳增长，杜绝低等级全点力量脆皮）
      const minSafeVit = (sl.level || 1) < 72 ? (30 + Math.floor((sl.level || 1) * 1.15)) : 30;
      if (curVit < minSafeVit && rem > 0) {
        const put = Math.min(rem, minSafeVit - curVit);
        b.vit += put; addedVit += put; curVit += put; rem -= put;
      }
      // 2) 依次补齐推荐基石/75%满挡线：力量 -> 敏捷 -> 精力
      if (plan.strTarget > curStr && rem > 0) {
        const put = Math.min(rem, plan.strTarget - curStr);
        b.str += put; addedStr += put; curStr += put; rem -= put;
      }
      if (plan.dexTarget > curDex && rem > 0) {
        const put = Math.min(rem, plan.dexTarget - curDex);
        b.dex += put; addedDex += put; curDex += put; rem -= put;
      }
      if (plan.eneTarget > curEne && rem > 0) {
        const put = Math.min(rem, plan.eneTarget - curEne);
        b.ene += put; addedEne += put; curEne += put; rem -= put;
      }
      // 3) 剩余溢出点按流派成长比例分配（纯法系精力封顶面板 291 防溢出 1.85x 上限）
      if (rem > 0) {
        const sp = plan.excessSplit || { str: 0, dex: 0, vit: 1, ene: 0 };
        let wantDex = Math.floor(rem * (sp.dex || 0));
        let wantEne = Math.floor(rem * (sp.ene || 0));
        if (wantEne > 0) {
          const maxUsefulEne = Math.max(0, 291 - curEne);
          wantEne = Math.min(wantEne, maxUsefulEne);
        }
        if (wantDex > 0) {
          b.dex += wantDex; addedDex += wantDex; rem -= wantDex;
        }
        if (wantEne > 0 && rem > 0) {
          const putE = Math.min(rem, wantEne);
          b.ene += putE; addedEne += putE; rem -= putE;
        }
        if (rem > 0) {
          b.vit += rem; addedVit += rem; rem = 0;
        }
      }
    }

    const secSumAfter = (b.secSkills || []).reduce((s, v) => s + (v || 0), 0);
    const stAfter = getHeroAggregatedStats();
    if (Game.combat && Game.combat.hero) {
      Game.combat.hero.maxHp = stAfter.maxHp;
      Game.combat.hero.maxMana = stAfter.maxMana;
      if (addedStr + addedDex + addedVit + addedEne > 0) {
        Game.combat.hero.hp = stAfter.maxHp;
        Game.combat.hero.mana = stAfter.maxMana;
      } else {
        Game.combat.hero.hp = Math.min(Game.combat.hero.hp, stAfter.maxHp);
        Game.combat.hero.mana = Math.min(Game.combat.hero.mana, stAfter.maxMana);
      }
      Game.combat.hero.totalF = calcMasteryActionFrames(Game.combat.hero.skillKind || 'chain_light', stAfter);
      Game.combat.hero.actionF = Math.max(1, Math.floor(Game.combat.hero.totalF * 0.45));
    }
    if (secSumBefore < 18 && secSumAfter >= 18) {
      const sSpec = getSecondaryDoctrineSpec(sl.secondaryMastery, b.secDoctrine);
      SoundFx.levelUpChime();
      pushLog(`★ 副专精满 18 点【二阶战场显化】已降临：${sSpec.manifestTitle} — ${sSpec.manifestDesc}！`, 'q-unique font-bold');
    } else {
      SoundFx.cubeTransmute();
    }
    ChronicleRuntime.syncLedgerScopesAndSave();
    const statParts = [];
    if (addedStr > 0) statParts.push(`力+${addedStr}`);
    if (addedDex > 0) statParts.push(`敏+${addedDex}`);
    if (addedVit > 0) statParts.push(`体+${addedVit}`);
    if (addedEne > 0) statParts.push(`精+${addedEne}`);
    const skParts = [];
    if (addedPri > 0) skParts.push(`主修+${addedPri}`);
    if (addedSec > 0) skParts.push(`副修+${addedSec}`);
    const msgSummary = [statParts.join('/'), skParts.join('/')].filter(Boolean).join(' · ');
    showToast(`★【${plan.archetypeTitle}】智能配点完成：${msgSummary}${routeLockWarn}`, 'gold');
    renderAll();
    if (typeof this.evaluateAndCelebrateBreakpoints === 'function') {
      this.evaluateAndCelebrateBreakpoints(false);
    }
    return { addedStat: addedStr + addedDex + addedVit + addedEne, addedSkill: addedPri + addedSec, plan };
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
    const isUltSlot = !isSec && (idx === 3 || idx === 5);
    const cap = isSec ? 12 : (isUltSlot ? 15 : 20);
    const arr = isSec ? b.secSkills : b.priSkills;
    if (idx < 0 || idx >= arr.length) return;
    if (!isSec) {
      const curDocHere = b.doctrine === 'B' ? 'B' : 'A';
      const isInactiveBranchSlot = (curDocHere === 'A' && (idx === 4 || idx === 5)) || (curDocHere === 'B' && (idx === 2 || idx === 3));
      if (isInactiveBranchSlot) {
        const targetRoute = curDocHere === 'A' ? 'B' : 'A';
        const curPriTitle = getPrimaryDoctrineV2(sl.primaryMastery, curDocHere)?.name || `路线${curDocHere}`;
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
      showToast(!isSec ? `该技能基础等级已达上限 Lv.${cap}（可通过装备+技能继续突破至最高 Lv.35）` : '副专精单槽上限 Lv.12（总池封顶 24 点，满 18 点开启战场显化）！', 'warn');
      return;
    }
    const treeRem = isSec ? Math.max(0, 24 - secSumBefore) : 999;
    const add = Math.min(Math.max(1, Math.floor(amount || 1)), pools.unspentSkill, cap - cur, treeRem);
    if (add <= 0) return;
    const priSumBefore = computeHostSlotPrimaryHardSumV4(sl);
    arr[idx] = cur + add;
    const priSumAfter = computeHostSlotPrimaryHardSumV4(sl);
    if (!isSec && priSumBefore < 10 && priSumAfter >= 10) {
      const mCode = resolveMasteryCodeForHostSlotV4(sl);
      const br = getMasteryDualBranchSpecsV4(mCode);
      SoundFx.levelUpChime();
      pushLog(`★ 主专精满 10 点！流派分支进阶已解锁：可在【${br.L.icon}${br.L.titleZh}】与【${br.R.icon}${br.R.titleZh}】之间择一定制形态！`, 'text-amber-300 font-bold');
      showToast(`已解锁流派分支进阶：【${br.L.titleZh} / ${br.R.titleZh}】可自由选择！`, 'gold');
    }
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
    ChronicleRuntime.v4Session?.syncFromShellSlot?.(sl);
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
      showToast('3 次阿卡拉免费洗点已用尽！请讨伐地狱四幕首领收集四色精华，在【祭坛 · 终局秘境】熔铸【赦免徽章】后再行洗点', 'warn');
      return;
    }
    b.str = 0; b.dex = 0; b.vit = 0; b.ene = 0;
    b.priSkills = [0, 0, 0, 0, 0, 0];
    b.secSkills = [0, 0, 0, 0];
    b.branchChoice = 'none';
    b.secInhChoiceId = null;
    if (sl.charBuildV2) sl.charBuildV2.priRanks = {};
    syncSlotCharBuildV2(sl);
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
    ChronicleRuntime.v4Session?.syncFromShellSlot?.(sl);
    ChronicleRuntime.syncLedgerScopesAndSave();
    showToast(`洗点重塑完成（${usedSource}）！全部属性/技能点已退回，主/副专精流派路线锁已同步解除`, 'gold');
    renderAll();
  },

  // Core-Sim v2: Dynamic C+ Route Skill Allocation by Skill ID
  allocateSkillV2ById(skillId: string, routeCode: string, amount = 1) {
    if (typeof ChronicleRuntime === 'undefined' || !ChronicleRuntime.initialized) return;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore || !skillId) return;
    const b = this.ensureBuild(sl);
    const curDocHere = b.doctrine || 'A';
    const doctrine = getMasteryPluginV2(sl.primaryMastery).doctrines[curDocHere];
    if (curDocHere === 'A' || curDocHere === 'B' || !doctrine ||
        ![doctrine.slots.aoe.id, doctrine.slots.single.id].includes(skillId) || !Number.isFinite(amount)) return;
    if (routeCode && routeCode !== 'ALL' && routeCode !== curDocHere) {
      const curPriV2 = getPrimaryDoctrineV2(sl.primaryMastery, curDocHere);
      showToast(`🔒 当前路线为【${curPriV2.name}】，请先切换至【路线${routeCode}】后再投入点数`, 'warn');
      return;
    }
    const pools = this.getPointPools(sl);
    if (pools.unspentSkill <= 0) {
      showToast('当前没有可用技能点，每升 1 级获得 +1 点专精技能点', 'info');
      return;
    }
    syncSlotCharBuildV2(sl);
    const priSumBefore = computeHostSlotPrimaryHardSumV4(sl);
    const isUltV2 = skillId === doctrine.slots.single.id;
    const capV2 = isUltV2 ? 15 : 20;
    const cur = Math.max(0, Number(sl.charBuildV2.priRanks[skillId]) || 0);
    if (cur >= capV2) {
      showToast(`该技能基础等级已达上限 Lv.${capV2}（可通过装备+技能继续突破）`, 'warn');
      return;
    }
    const add = Math.min(Math.max(1, Math.floor(amount || 1)), pools.unspentSkill, capV2 - cur);
    if (add <= 0) return;
    sl.charBuildV2.priRanks[skillId] = cur + add;
    const priSumAfter = computeHostSlotPrimaryHardSumV4(sl);
    if (priSumBefore < 10 && priSumAfter >= 10) {
      const br = getMasteryDualBranchSpecsV4(resolveMasteryCodeForHostSlotV4(sl));
      SoundFx.levelUpChime();
      showToast(`已解锁流派分支进阶：【${br.L.titleZh} / ${br.R.titleZh}】可自由选择！`, 'gold');
    }
    SoundFx.socketClink();
    ChronicleRuntime.v4Session?.syncFromShellSlot?.(sl);
    ChronicleRuntime.syncLedgerScopesAndSave();
    renderAll();
  },

  // Core-Sim v2: Switch mounted 5th-slot `oskill` when multiple equipment oskills are worn
  setMountedFifthSlotOskill(oskillId: string | null) {
    const hasCr = typeof ChronicleRuntime !== 'undefined' && (ChronicleRuntime.initialized || (Array.isArray(ChronicleRuntime.slots) && ChronicleRuntime.slots.length > 0));
    if (!hasCr) return false;
    const sl = ChronicleRuntime.getActiveSlot();
    if (!sl || sl.isFallenHardcore) return false;
    this.ensureBuild(sl);
    syncSlotCharBuildV2(sl);
    sl.charBuild.mountedOskillId = oskillId || null;
    sl.charBuildV2.mountedOskillId = oskillId || null;
    const stAfter = getHeroAggregatedStats();
    const mounted = stAfter.mounted_oskill_v2;
    if (ChronicleRuntime.initialized) ChronicleRuntime.syncLedgerScopesAndSave();
    if (mounted) {
      showToast(`★ 第 5 主动槽已切换挂载：【${mounted.spec.name}】(实战 Lv.${mounted.effectiveSkillLevel})`, 'gold');
    } else if (!oskillId) {
      showToast('已卸下第 5 主动槽挂载技能（恢复空槽，不抢占本命主攻帧数）', 'info');
    }
    renderAll();
    return true;
  },

  // Manual casts share the live scheduler's cooldowns, charges and action budget.
  triggerFifthSlotOskillManual() {
    const sl = ChronicleRuntime.initialized ? ChronicleRuntime.getActiveSlot() : null;
    const c = Game.combat;
    if (!sl || sl.isFallenHardcore || !c?.hero || c.hero.hp <= 0) return false;
    const st = getHeroAggregatedStats();
    const avail = Array.isArray(st.available_oskills_v2) ? st.available_oskills_v2 : [];
    const mounted = st.mounted_oskill_v2 || null;
    if (!mounted) {
      const blocked = avail.find((x: any) => !x.eligibleToActivate);
      if (blocked) {
        showToast(`🔒 第 5 槽【${blocked.spec.name}】受切手防火墙拦截：${blocked.ineligibleReason}`, 'warn');
      } else {
        showToast('第 5 主动槽为空：请先在角色页选择并挂载装备赋予的技能', 'info');
      }
      return false;
    }
    if ((c.tick || 0) < (c.oskillActionReadyAt || 0)) {
      const remSec = (((c.oskillActionReadyAt || 0) - (c.tick || 0)) / 25).toFixed(1);
      showToast(`⏳ 第 5 槽【${mounted.spec.name}】施放动作中 (${remSec}s)`, 'info');
      return false;
    }
    const aliveEnemies = (c.enemies || []).filter((e: any) => e && e.hp > 0);
    if (aliveEnemies.length === 0 && (mounted.spec.gambitCategory === 'active_combat' || mounted.spec.gambitCategory === 'tactical_zone')) {
      showToast(`第 5 槽【${mounted.spec.name}】需要场上存在目标才可施放`, 'info');
      return false;
    }
    const baseState = c.oskillStateV2 ?? createCombatStateV2();
    const previewState = {
      ...baseState,
      currentTick: c.tick || 0,
      mana: c.hero.mana || 0,
      effects: activeOskillEffectsV2({ ...baseState, currentTick: c.tick || 0 }, avail),
      mercHpRatio: c.merc && c.merc.maxHp > 0 && c.merc.hp > 0 ? c.merc.hp / c.merc.maxHp : 1,
      heroUnderDanger: c.hero.hp > 0 && c.hero.hp / Math.max(1, c.hero.maxHp) <= 0.35,
      aliveEnemyCount: aliveEnemies.length,
      hasEliteOrBoss: aliveEnemies.some((e: any) => e.isElite || e.isBoss),
    };
    const previewDec = evaluateFifthSlotGambitTickV2(mounted, previewState, undefined, true);
    if (!previewDec.shouldTrigger) {
      showToast(`第 5 槽【${mounted.spec.name}】暂不可施放：${previewDec.reason}`, 'info');
      return false;
    }
    c.manualOskillRequested = true;
    renderAll();
    return true;
  },
};
