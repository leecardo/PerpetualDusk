/**
 * PerpetualDusk V4.4 (`v4.4.0.6`) · Concrete Skill Damage & +1/+2 Point Differential Breakdown
 * Provides exact live-character and Wiki-baseline numbers at Current / +1 Point / +2 Points
 * plus per-slot allocation priority badges across all 18 primary masteries (`1A..8C`),
 * including V4.4-M05 & V4.4-M06 `1A..8C` `T [5]` continuous + `◆5/◆10/◆15` milestones and `8C-P` continuous scaling.
 */

import type { MasteryDefinitionV4, MasteryIdV4, PrimarySlotIdV4 } from '../../core-sim/v4/contracts';
import { requiredKickOrbs6BV48 } from '../../core-sim/v4/masteries/c6_assassin/assassinHandlers6A6B';
import {
  compute1AShockDurationFramesV44,
  compute1BPhasePenetrationPctV44,
  compute2ABoneRecastHealV44,
  compute2ASacrificeBlastScaleV44,
  compute2BBlightCatalystBonusV44,
  compute3AThermalTrimBaseV44,
  compute3BPullRadiusV44,
  compute4AParryChanceV44,
  compute4AParryOverflowCounterBonusV44,
  compute4BMissingLifeHealRatioV44,
  compute4CShockwaveSlowPctV44,
  compute5AHammerBaseV48,
  compute5ASanctumPulseRatioV44,
  compute5BLeftArmorBonusPctV44,
  compute5CVowHealRatioV46,
  compute6AMinePenetrationPctV44,
  compute6AReloadAmmoV44,
  compute6ASentryVolleyBonusV44,
  compute6BDodgeBonusV44,
  compute7APreyMarkResDebuffPctV44,
  compute7BTetherRetentionBonusV44,
  compute8AStormPulseBonusV44,
  compute8BRoarAttackDebuffRatioV44,
  compute8CHealInjuredRatioV44,
  compute8CReviveLifeRatioV44,
} from '../../core-sim/v4/masteries/tacticalSlotMilestonesV44';
import {
  computeHunterMarkFocusMultV44,
  skillLevelGrowthMultiplierV4,
} from '../../core-sim/v4/progression/skillPools';
import { skillRoles } from './skillGuide';
import { escHtmlV41 as esc } from './v41ItemFormatterZh';

export interface SkillEvalContextV43 {
  readonly masteryId: MasteryIdV4;
  readonly heroLevel: number;
  readonly branch: 'none' | 'L' | 'R';
  readonly awakened: boolean;
  readonly effLevels: Record<PrimarySlotIdV4, number>;
  readonly hardRanks: Record<PrimarySlotIdV4, number>;
  readonly weaponScalar: number;
  readonly weaponPhysRaw: number;
  readonly spellScalar: number;
  readonly spellFlat: number;
  readonly casterIncMult: number;
  readonly shieldScalar: number;
  readonly bootScalar: number;
  readonly clawScalar: number;
  readonly armor: number;
  readonly isBaselineSample: boolean;
}

export interface SlotPointPreviewV43 {
  readonly allocBadge: string;
  readonly allocTone: string;
  readonly allocReason: string;
  readonly atCur: string;
  readonly atPlus1: string;
  readonly atPlus2: string;
  readonly diffHint: string;
}

const r0 = (n: number) => Math.round(n);
const p1 = (n: number) => `${Number((n * 100).toFixed(1))}%`;
const gMult = (lv: number) => skillLevelGrowthMultiplierV4(Math.min(40, Math.max(1, lv)));

export function createWikiBaselineContextV43(masteryId: MasteryIdV4): SkillEvalContextV43 {
  return {
    masteryId,
    heroLevel: 20,
    branch: 'none',
    awakened: false,
    effLevels: { P: 1, Q: 1, T: 1, U: 1 },
    hardRanks: { P: 0, Q: 0, T: 0, U: 0 },
    weaponScalar: 100,
    weaponPhysRaw: 90,
    spellScalar: 100,
    spellFlat: 16,
    casterIncMult: 1,
    shieldScalar: 110,
    bootScalar: 105,
    clawScalar: 110,
    armor: 420,
    isBaselineSample: true,
  };
}

export function buildLiveSkillEvalContextV43(
  masteryId: MasteryIdV4,
  sl: any,
  st: any,
  branch: 'none' | 'L' | 'R',
  awakened: boolean,
  effLevels: Record<PrimarySlotIdV4, number>,
  hardRanks: Record<PrimarySlotIdV4, number>,
): SkillEvalContextV43 {
  const edMult = 1 + Math.max(0, Number(st?.enhanced_damage_pct || 0)) / 100;
  const casterMult = 1 + Math.max(0, Number(st?.v2_caster_ene_inc_pct || 0) + Number(st?.inc_dmg_all_v2 || 0)) / 100;
  const bootMult = 1 + Math.max(0, Number(st?.enhanced_damage_pct || 0) + Number(st?.inc_dmg_all_v2 || 0)) / 100;
  const clawMult = 1 + Math.max(0, Number(st?.enhanced_damage_pct || 0) + Number(st?.v41ClawBodyScalePct || 0)) / 100;
  const wRaw = Math.max(12, Number(st?.v41WeaponPhys || 0) + Number(st?.v41WeaponElemFlatSum || 0));
  const sRaw = Math.max(14, Number(st?.v41SpellBaseScalar || 0) + Number(st?.v41SpellAddedFlatSum || 0));
  const bRaw = Math.max(16, Number(st?.v41ShieldSmitePhys || 0) + Number(st?.v41ShieldSmiteElemFlatSum || 0));
  const kRaw = Math.max(16, Number(st?.v41BootKickPhys || 0) + Number(st?.v41BootKickElemFlatSum || 0));
  const cRaw = Math.max(16, Number(st?.v41ClawBodyPhys || 0) + Number(st?.v41ClawBodyElemFlatSum || 0));
  return {
    masteryId,
    heroLevel: Math.max(1, Number(sl?.level || 1)),
    branch,
    awakened,
    effLevels,
    hardRanks,
    weaponScalar: wRaw * edMult,
    weaponPhysRaw: Math.max(10, Number(st?.v41WeaponPhys || 12)),
    spellScalar: sRaw * casterMult,
    spellFlat: Math.max(0, Number(masteryId === '5A' ? st?.v41SpellAddedFlat?.[5] ?? 0 : st?.v41SpellAddedFlatSum || 0)),
    casterIncMult: masteryId === '5A' ? 1 + Number(st?.inc_dmg_by_elem?.magic || 0) / 100 : casterMult,
    shieldScalar: bRaw * edMult,
    bootScalar: kRaw * bootMult,
    clawScalar: cRaw * clawMult,
    armor: Math.max(0, Number(st?.armor || 0)),
    isBaselineSample: false,
  };
}

export const MASTERY_ALLOC_ORDER_ZH_V43: Record<MasteryIdV4, string> = {
  '1A': '推荐加点：主加 [7]连弧释放(Q) → 副加 [8]秘术法盾(U) → [5]导雷折光(T)按5/10/15投入点拿3层感电、-25F回12蓝与单目标+2折射 → [6]电击建势(P)凑5/10/15协同。',
  '1B': '推荐加点：主加 [7]塑能释放(Q) → 副加 [8]双极极化强化(U) → [5]调相矩阵(T)每级+0.45%异色穿抗且5/10/15投入点开零耗回蓝、子段+45%与冰火临抗 → [6]建立元素(P)凑协同。',
  '2A': '推荐加点：优先对点 [7]补员与号令(Q) 与 [8]主从保护(U) → [5]白骨重铸/骸骨献祭(T，0点可献祭骷髅，5点减伤/多返骨，10点献祭魔像，15点零耗骨/白骨盾) → [6]制骨重启(P)1点产骨。',
  '2B': '推荐加点：双核主加 [7]毒雾与遗骸爆破(Q) 与 [6]施毒与造尸(P) → 副加 [8]瘟疫强化(U) 与 [5]补充媒介(T，4s疫源催化增伤+5点双尸/10点毒火易伤/15点首领返蓝)。',
  '2C': '推荐加点：主加 [7]宿命崩解(Q) → 副加 [8]深渊巫域(U，扩3烙印并发与异常流速) 与 [6]厄咒编织(P) → [5]灾厄转嫁(T，5点双层净化、10点封首领闪现、15点净化护盾)。',
  '3A': '推荐加点：双核优先 [7]星轨释放(Q) 与 [8]轨道星体(U) → [5]校温散热(T，每级+1.1散热，5点回10%蓝、10点星体脉冲+16%、15点强解过载) → 补 [6]星辉升温(P)协同。',
  '3B': '推荐加点：主加 [7]奇点坍缩(Q) → 副加 [8]熵盾转化(U) → [5]引力牵引(T，扩聚怪半径与安全蓄热，5点减速秘法易伤、10点首领补热-25F、15点前置熵盾) 与 [6]引力积热(P)。',
  '4A': '推荐加点：主加 [7]旋风斩舞(Q) → 副加 [8]战吼激昂(U) 与 [6]双刃交锋(P) → [5]武器招架(T，16级满48%招架且超16级每级+1.2%反击直伤，5/10/15投入点开怒气延窗与免硬直减怒耗)。',
  '4B': '推荐加点：主加 [7]舍身裂斩(Q) 与 [8]血誓契约(U) → 副加 [6]渴血猛攻(P) 与 [5]血誓终结(T，每级增突进伤与已损回血，5点延流血、10点15%减伤、15点<35%斩杀返Q半血耗)。',
  '4C': '推荐加点：主加 [7]蓄势重击(Q) → 副加 [8]巨武精通(U) 与 [6]破军斩(P) → [5]战跃接敌(T，每级增跳斩与冲击减速，5点+2怒、10点缩蓄力/扩横扫、15点+25%护甲免硬直)。',
  '5A': '推荐加点：双核主加 [6]神圣铸锤(P，12帧高频脉冲) 与 [7]祝锤回收与阵列(Q) → 副加 [8]圣辉祝福(U) → [5]阵地调度(T，激发单次合一圣环脉冲，5点延锤寿、10点-25F下次P零蓝、15点3脉冲缩至10F)。',
  '5B': '推荐加点：主加 [7]圣盾裁决(Q) 与 [8]荆棘圣印(U) → 副加 [6]圣盾猛击(P) 与 [5]坚壁防护(T，左+18%+1%/级护甲、右荆棘盾反，5点+1裁决、10点左Q+16%/右-25F、15点12%圣盾+8%全元抗)。',
  '5C': '推荐加点：先将 [8] 三重圣环升到 8 级，开启祈福光环。主加 [7] 圣歌齐奏，副加 [6] 圣律导引。需要解除诅咒时，给 [5] 净世誓言投入 5 点。',
  '6A': '推荐加点：双核主加 [6]机关布设(P) 与 [7]超载与齐爆(Q) → 副加 [8]引线网络(U) → [5]校靶重装(T，左装弹+下2发齐射增伤、右诡雷火穿，5点+2弹/空场补雷、10点-20F锁首领、15点+18%部署速度)。',
  '6B': '推荐加点：主加 [7]凤凰踢击释放(Q) 与 [8]回环护体(U) → 副加 [6]聚势爪击(P) 与 [5]凝神步法(T，每级+0.7%闪避，5点+1珠、10点留珠+10%必耗1珠、15点解冰缓且下次踢击+15%)。',
  '6C': '推荐加点：主加 [7]幽影绝杀(Q) 与 [8]暮影分身(U，分身复刻+消解减伤) → 副加 [6]影毒裂刃(P，双异常底值) 与 [5]影散震爆(T，5点净毒血+2死印、10点首领迷乱、15点免冰缓+12%闪避)。',
  '7A': '推荐加点：主加 [7]天羽齐射(Q) → 副加 [8]风弦专注(U) 与 [6]穿云箭(P) → [5]猎物印记(T，-8%～-20%不破免降抗且首领折半，5点+1瞄准、10点阵亡6m跳传、15点印记下2次Q+8%暴击)。',
  '7B': '推荐加点：主加 [7]裂变回旋(Q) → 副加 [8]弹道精通(U) 与 [6]疾掷建势(P) → [5]引索调度(T，3次投掷提速与分裂折返保持率+0.6%/级，5点+1势能、10点+1链/接斧回8蓝、15点-20F单体Q+16%)。',
  '8A': '推荐加点：双核主加 [7]火山地裂(Q，火焰脉冲) 与 [6]龙卷风径(P，物理风脉冲，风火交叠×1.18) → 副加 [8]灾变维持(U) → [5]风眼迁移(T，微聚+2脉冲增伤，5点延寿、10点-20F补互补场、15点场内14%减伤)。',
  '8B': '推荐加点：主加 [7]狂袭与震地(Q) 与 [8]兽心常驻(U) → 副加 [6]兽击撕裂(P) 与 [5]追猎咆哮(T，猛扑物伤+咆哮降敌攻5%～14%，5点+1野性回4%血、10点狼+14%攻速/熊震地盾、15点满野性Q免硬直)。',
  '8C': '推荐加点：优先对点 [7]群兽奔袭(Q) 与 [8]野性共鸣(U) → 双修 [6]猎手印记(P，18%～30%集火+5/10/15协同) 与 [5]自然复苏(T，85%～100%复苏/伤兽治疗，5点22%减伤免控、10点-25F双目标、15点兽群+12%攻速)。',
};

function synMult(otherHard: number): number {
  return 1 + Math.min(9, Math.floor(Math.max(0, otherHard) / 5) * 3) / 100;
}

function tierFromHard(hardPts: number): 0 | 5 | 10 | 15 {
  return hardPts >= 15 ? 15 : hardPts >= 10 ? 10 : hardPts >= 5 ? 5 : 0;
}

function evalSlotAtLevelV43(ctx: SkillEvalContextV43, slot: PrimarySlotIdV4, lvRaw: number, hardDelta = 0): string {
  const lv = Math.min(40, Math.max(1, lvRaw));
  const L = ctx.heroLevel;
  const br = ctx.branch;
  const u = slot === 'U' ? lv : Math.max(1, ctx.effLevels.U || 1);
  const q = slot === 'Q' ? lv : Math.max(1, ctx.effLevels.Q || 1);
  const p = slot === 'P' ? lv : Math.max(1, ctx.effLevels.P || 1);
  const g = gMult(lv);
  const hardSlot = Math.max(0, (ctx.hardRanks[slot] ?? 0) + hardDelta);
  const tier = tierFromHard(hardSlot);
  const synP = synMult(ctx.hardRanks.Q);
  const synQ = synMult(slot === 'P' ? hardSlot : ctx.hardRanks.P);

  if (ctx.masteryId === '2C') {
    const mHex = 1 + 0.015 * u;
    if (slot === 'P') {
      const strip = Math.min(36, Math.round((10 + 0.45 * (lv - 1)) * mHex));
      return `秘法直伤 ${r0(ctx.spellScalar * 0.82 * g * synP * (1 + 0.02 * u))} + 破抗-${strip}%/衰弱/苦痛烙印`;
    }
    if (slot === 'Q') {
      const hit0 = r0((42 + 4.1 * L + 5.2 * lv + ctx.spellFlat * 0.85) * ctx.casterIncMult * synQ * (1 + 0.025 * u));
      const hit3 = r0((42 + 4.1 * L + 5.2 * lv + ctx.spellFlat * 0.85) * ctx.casterIncMult * 1.96 * synQ * (1 + 0.025 * u));
      const dot3 = r0((20 + 2 * L + 2.6 * lv) * 1.75 * synQ);
      return `0印 ${hit0} ～ 3满印 ${hit3} 秘法伤 + 剧毒 ${dot3}/秒${br === 'R' ? ' + 爆碎65%余毒' : ''}`;
    }
    if (slot === 'T') {
      const dot = r0(26 + 2.4 * L + 3.4 * lv);
      const mTail = tier >= 15 ? ' · 净2层DoT · 封首领闪现 · 最高24%护盾' : tier >= 10 ? ' · 净2层DoT · 4s封首领闪现' : tier >= 5 ? ' · 每类净2层DoT' : '';
      return `剥离1诅咒+DoT → 转嫁逆咒毒 ${dot}/秒(5s)${mTail}`;
    }
    const cMax = br === 'L' || lv >= 12 ? 3 : 2;
    return `咒域并发 ${cMax} 烙印 · 异常跳伤提速 +${Number((Math.min(0.32, 0.12 + 0.006 * lv) * 100).toFixed(1))}%`;
  }
  if (ctx.masteryId === '5C') {
    const mAura = 1 + 0.018 * u;
    const rho = br === 'L' ? 0.55 : 0.35;
    const pulse = (28 + 2.3 * L + 4.8 * u + ctx.spellFlat * 0.65) * mAura * (1 + 0.45 * rho);
    if (slot === 'P') return `雷伤 ${r0(ctx.spellScalar * 0.90 * g * synP)} · 命中 +1 音节（最多 4 枚）`;
    if (slot === 'Q') {
      const aCnt = u >= 8 ? 3 : 2;
      const baseQ = (46 + 4.2 * L + 5.8 * lv + ctx.spellFlat * 0.80) * ctx.casterIncMult * (1 + 0.18 * aCnt) * synQ * mAura;
      return `光环开启时群攻主目标：1音节 ${r0(baseQ * 1.22 * 0.78)} ～ 4音节 ${r0(baseQ * 1.88 * 0.78)} · 护盾为最大生命的 5.5%～10%`;
    }
    if (slot === 'T') {
      const bonus = (tier >= 5 ? ' · 解咒，冷却缩短 0.6 秒' : '') + (tier >= 10 ? ' · 四系最大抗性 +4%' : '') + (tier >= 15 ? ' · 获得音节，净化成功后下次齐奏伤害 +18%' : '');
      return `恢复最大生命的 ${p1(compute5CVowHealRatioV46(lv))} · 每种持续伤害清除 2 层${bonus}`;
    }
    const res4 = Math.min(48, Math.round((16 + 0.7 * lv) * (1 + 0.018 * lv)));
    return `惩戒脉冲底值 ${r0(pulse)}（每 ${br === 'L' ? '0.72' : '1'} 秒） · 坚毅四抗 +${res4}%${lv >= 8 ? ' · 祈福生效' : ''}`;
  }
  if (ctx.masteryId === '6C') {
    if (slot === 'P') {
      const pois = r0((16 + 1.6 * L + 2.1 * lv + 0.22 * ctx.weaponPhysRaw) * synP);
      const bld = r0((14 + 1.4 * L + 1.8 * lv + 0.24 * ctx.weaponPhysRaw) * synP);
      return `直伤 ${r0(ctx.weaponScalar * 0.78 * g * synP)} + 毒${pois}/s + 血${bld}/s + 1死印`;
    }
    if (slot === 'Q') {
      const base = ctx.weaponScalar * 1.18 * g * synQ;
      const eta = p1(Math.min(1.15, 0.45 + 0.02 * lv) * (br === 'R' ? 1.30 : 1));
      return `0印 ${r0(base)} ～ 5印双异常 ${r0(base * 1.45 * 1.16)} 物伤 + 催化毒血×${eta}`;
    }
    if (slot === 'T') {
      const blast = r0((32 + 3 * L + 4.2 * lv) * ctx.casterIncMult);
      const mTail = tier >= 15 ? ' · 净2层毒血+2印 · 首领迷乱 · 4s免冰缓+12%闪避' : tier >= 10 ? ' · 净2层毒血+2印 · 4s首领迷乱' : tier >= 5 ? ' · 净2层毒血+2死印' : '';
      return `6s暗影消解 + 震爆 ${blast} 秘法伤${mTail}`;
    }
    const kappa = br === 'L' ? `2具×${p1(0.42 + 0.006 * lv)}` : `1具×${p1(0.55 + 0.008 * lv)}`;
    return `分身复刻 ${kappa} 直伤 · 消解四抗 +${Math.min(38, Math.round(12 + 0.85 * lv))}%`;
  }
  switch (ctx.masteryId) {
    case '1A': {
      const uM = 1 + 0.025 * u;
      if (slot === 'P') return `约 ${r0(ctx.spellScalar * 1.0 * g * synP * uM)} 闪电伤（${p1(g)}倍率）`;
      if (slot === 'Q') {
        const base = ctx.spellScalar * 1.45 * g * synQ * uM * (br === 'R' ? 1.25 : 1);
        const shock = r0((18 + 2.2 * L + 1.8 * lv) * uM);
        return br === 'R' ? `直伤 ${r0(base)} + 感电引爆 ${shock}/层` : `单跳约 ${r0(base)} 闪电伤（${p1(1.45 * g)}）`;
      }
      if (slot === 'T') {
        const dur = compute1AShockDurationFramesV44(lv);
        const stacks = tier >= 5 ? 3 : 2;
        const mTail = tier >= 15 ? ' · 125F回12蓝 · 单体Q+2折射' : tier >= 10 ? ' · 125F回12蓝' : '';
        return `折光 ${r0(ctx.spellScalar * g * uM)} 雷伤 + ${stacks}层感电(${dur}F)${mTail}`;
      }
      return `法盾吸收 ${p1(Math.min(0.65, 0.38 + 0.015 * lv))} · 全闪电 +${Number((2.5 * lv).toFixed(1))}%`;
    }
    case '1B': {
      const uM = 1 + 0.025 * u;
      const rM = br === 'R' ? 1.38 : 1;
      if (slot === 'P') return `约 ${r0(ctx.spellScalar * g * synP * uM * rM)} 冰冷伤（${p1(g * rM)}）`;
      if (slot === 'Q') {
        const hit = r0(ctx.spellScalar * 1.45 * g * synQ * uM * rM);
        const extra = br === 'R' ? `冰爆+${r0((28 + 2.2 * L + 2.4 * lv) * uM)}` : `热冲击+${r0((26 + 2 * L + 1.8 * lv) * uM)}`;
        return `直伤 ${hit} · ${extra}`;
      }
      if (slot === 'T') {
        const pen = compute1BPhasePenetrationPctV44(lv);
        const mTail = tier >= 15 ? ' · 0耗回8%蓝 · 子段+45% · 100F+8%冰火抗' : tier >= 10 ? ' · 0耗回8%蓝 · 下次Q子段+45%' : tier >= 5 ? ' · 0耗回8%蓝' : '';
        return `异色法术 +${Number(pen.toFixed(2))}% 元素穿透${mTail}`;
      }
      return `全冰火 +${Number((2.5 * lv).toFixed(1))}% · 交替回蓝 ${p1(Math.min(0.4, 0.25 + 0.01 * lv))}`;
    }
    case '2A': {
      const S = Math.max(0.65, (0.55 + 0.032 * (L - 1)) * (1 + 0.045 * q + 0.035 * u));
      if (slot === 'P') return `约 ${r0(ctx.spellScalar * g * synP * (1 + 0.02 * u))} 物理伤 + 1骨骸`;
      if (slot === 'Q') {
        return br === 'R'
          ? `魔像 ${r0(320 * S)}血/${r0(50 * S)}攻 · 集火 ${r0(ctx.spellScalar * 1.45 * g * 1.1 * (1 + 0.025 * u))}`
          : `盾卫 ${r0(190 * S)}血/${r0(21 * S)}攻 · 法师 ${r0(30 * S)}攻`;
      }
      if (slot === 'T') {
        const heal = compute2ABoneRecastHealV44(lv, L);
        const sacMult = p1(compute2ASacrificeBlastScaleV44(lv));
        const mTail = tier >= 15 ? (br === 'R' ? ' · 可献祭魔像返50%蓝+14%白骨盾' : ' · 可献祭魔像+下次Q零耗骨') : tier >= 10 ? ' · 18%减伤/+3骨 · 可献祭魔像' : tier >= 5 ? ' · 18%减伤 / 献祭+3骨' : '';
        return `亡灵治疗 ${heal} · 献祭爆破 ${sacMult}${mTail}`;
      }
      return `亡灵攻血系数 +${Number((3.5 * lv).toFixed(1))}% · 集火 +${Number((2.5 * lv).toFixed(1))}%`;
    }
    case '2B': {
      const uM = 1 + 0.025 * u;
      if (slot === 'P') {
        const hit = r0(ctx.spellScalar * g * synP * uM);
        const dot = r0((22 + 2.2 * L + 2.4 * lv) * uM * (br === 'L' ? 1.55 : 1.15));
        return `直伤 ${hit} + 剧毒 ${dot}/秒(5秒)`;
      }
      if (slot === 'Q') {
        const hit = r0(ctx.spellScalar * 1.45 * g * synQ * uM);
        return br === 'L' ? `直伤 ${hit} + 催化瘟毒×${p1(2.4 * (0.72 + 0.018 * lv) * uM)}(不消耗毒层)` : `直伤 ${hit} + 尸爆 ${r0((48 + 4.4 * L + 4.5 * lv) * uM)}`;
      }
      if (slot === 'T') {
        const catPct = Number((compute2BBlightCatalystBonusV44(lv) * 100).toFixed(1));
        const corpseCnt = tier >= 5 ? '2' : (ctx.awakened ? '1～2' : '1');
        const mTail = tier >= 15 ? ' · 100F+10%毒火易伤 · 首领返Q 45%蓝' : tier >= 10 ? ' · 100F+10%/5%毒火易伤' : '';
        return `造 ${corpseCnt} 尸 + 4s疫源催化下次Q +${catPct}%${mTail}`;
      }
      return `全毒直伤/毒雾/尸爆 +${Number((2.5 * lv).toFixed(1))}%`;
    }
    case '3A': {
      const uM = 1 + 0.02 * u;
      if (slot === 'P') return `约 ${r0(ctx.spellScalar * g * synP)} 秘法伤 + 22热量`;
      if (slot === 'Q') {
        const base = ctx.spellScalar * 1.45 * g * synQ * uM;
        return br === 'R' ? `常规 ${r0(base)} / 过载 ${r0(base * 2.35)}` : `常规 ${r0(base)} / 控温区 ${r0(base * 1.28)}`;
      }
      if (slot === 'T') {
        const diss = Number(compute3AThermalTrimBaseV44(lv).toFixed(1));
        const mTail = tier >= 15 ? ' · 回10%蓝 · 稳态3脉冲+16% · 可强解过载' : tier >= 10 ? ' · 回10%蓝 · 稳态星体3脉冲+16%' : tier >= 5 ? ' · 回流10%可用魔力' : '';
        return `基础散热 ${diss} 点${mTail}`;
      }
      const pulse = r0((24 + 1.15 * L + 4.5 * lv) * ctx.casterIncMult);
      return `单星每0.6秒 ${pulse} 伤(最多3颗) · 主攻 +${2 * lv}%`;
    }
    case '3B': {
      const uM = 1 + 0.025 * u;
      if (slot === 'P') return `约 ${r0(ctx.spellScalar * g * synP * uM)} 秘法伤 + 28热量`;
      if (slot === 'Q') {
        const base = ctx.spellScalar * 1.45 * g * synQ * uM;
        return `空热 ${r0(base)} ～ 蓄热 ${r0(base * (br === 'R' ? 2.45 : 1.225))} 秘法伤`;
      }
      if (slot === 'T') {
        const rad = Number(compute3BPullRadiusV44(lv).toFixed(2));
        const safeHeat = Number(Math.min(98, 15 + 0.5 * (lv - 1)).toFixed(1));
        const mTail = tier >= 15 ? ' · 减速+8%秘法易伤 · 115F首领补热 · 14%熵盾' : tier >= 10 ? ' · 减速+8%秘法易伤 · 115F首领安全+10热' : tier >= 5 ? ' · 2.5s减速+8%/4%秘法易伤' : '';
        return `聚拢 ${rad}m + 安全蓄热 ${safeHeat}（封顶98）${mTail}`;
      }
      return `全技能 +${Number((2.5 * lv).toFixed(1))}% · 奇点护盾转化 +${4 * lv}%`;
    }
    case '4A': {
      const uM = 1 + 0.025 * u;
      if (slot === 'P') return `单手约 ${r0(ctx.weaponScalar * g * synP * uM * (br === 'L' ? 1.2 : 1))} 物伤 + 2怒气`;
      if (slot === 'Q') {
        const tot = ctx.weaponScalar * 1.45 * g * synQ * 1.36 * uM * (br === 'L' ? 1.28 : 1);
        return `旋风总伤约 ${r0(tot)}（${br === 'R' ? '4段连击' : '2段挥砍'}）`;
      }
      if (slot === 'T') {
        const over = compute4AParryOverflowCounterBonusV44(lv);
        const cntDmg = r0(ctx.weaponScalar * g * (1 + over) * uM);
        const overTxt = over > 0 ? `(+${p1(over)}超额)` : '';
        const mTail = tier >= 15 ? ' · +2怒/延窗 · 免硬直+2s旋风-1怒' : tier >= 10 ? ' · +2怒/窗口50F · 首反延+20F' : tier >= 5 ? ' · +2怒气/窗口50F' : '';
        return `反击 ${cntDmg}${overTxt} 物伤 · 招架率 ${p1(compute4AParryChanceV44(lv))}${mTail}`;
      }
      return `全双持近战独立增伤 +${Number((2.5 * lv).toFixed(1))}%`;
    }
    case '4B': {
      const uM = 1 + 0.028 * u;
      if (slot === 'P') {
        const hit = r0(ctx.weaponScalar * g * synP * uM);
        const bleed = r0((22 + 2 * L + 2 * lv) * (1 + 0.025 * u) * 1.25);
        return `直伤 ${hit} + 回血 ${r0((br === 'L' ? 22 : 14) * (1 + 0.03 * u))} + 流血 ${bleed}/秒`;
      }
      if (slot === 'Q') {
        const base = ctx.weaponScalar * 1.45 * g * synQ * uM;
        return `基础 ${r0(base)} ～ 满燃血 ${r0(base * 1.65)} 物伤 + 抽流血`;
      }
      if (slot === 'T') {
        const missHeal = p1(compute4BMissingLifeHealRatioV44(lv));
        const mTail = tier >= 15 ? ' · 流血+1.8s · 15%减伤 · <35%斩杀+18%返Q半血' : tier >= 10 ? ' · 流血+1.8s · 2.5s获15%减伤' : tier >= 5 ? ' · 流血延长+1.8s' : '';
        return `突进 ${r0(ctx.weaponScalar * g * uM)} 物伤 + 回复已损生命 ${missHeal}${mTail}`;
      }
      return `全伤 +${Number((2.8 * lv).toFixed(1))}% · 回血/流血引爆 +${3 * lv}%`;
    }
    case '4C': {
      const uM = 1 + 0.028 * u;
      if (slot === 'P') return `约 ${r0(ctx.weaponScalar * g * synP * uM)} 重武物伤 + 1怒气`;
      if (slot === 'Q') {
        if (br === 'R') {
          const hit = r0(ctx.weaponScalar * 1.45 * g * synQ * uM * 2.25);
          const shock = r0((24 + ctx.weaponPhysRaw * 0.52 + 5 * lv + 2.2 * L) * (1 + 0.025 * u));
          return `满蓄 ${hit} + 裂地余震 ${shock}`;
        }
        return `重斩约 ${r0(ctx.weaponScalar * 1.45 * g * synQ * uM * 1.25)} 物伤`;
      }
      if (slot === 'T') {
        const slow = p1(compute4CShockwaveSlowPctV44(lv));
        const m10 = br === 'R' ? '下次Q蓄力×0.72' : '2次横扫半径+18%';
        const mTail = tier >= 15 ? ` · +2怒 · ${m10} · 30F护甲+25%免硬直` : tier >= 10 ? ` · +2怒 · ${m10}` : tier >= 5 ? ' · 落地+2怒气' : '';
        return `跳斩 ${r0(ctx.weaponScalar * g * uM)} 物伤 + 冲击减速 ${slow}${mTail}`;
      }
      return `全重武 +${Number((2.8 * lv).toFixed(1))}% · 右分支蓄力帧 ${Math.max(4, Math.ceil(14 / (1.15 + 0.01 * lv)))}F`;
    }
    case '5A': {
      const A = (1.14 + 0.025 * u) * (ctx.awakened ? 1.22 : 1);
      const singlePulse = compute5AHammerBaseV48(L, p, ctx.spellFlat) * ctx.casterIncMult * synP * A;
      if (slot === 'P') {
        return `光环开启时，单锤每0.48秒约 ${r0(singlePulse)} 魔伤（上限${br === 'R' ? 5 : 3}锤，未计敌群修正）`;
      }
      if (slot === 'Q') {
        const recall = br === 'R' ? '' : ` + 引爆范围内祝锤${ctx.awakened ? 85 : 75}%余伤`;
        return `直伤 ${r0(ctx.spellScalar * 1.45 * g * synQ * A)}${recall}`;
      }
      if (slot === 'T') {
        const ring1 = r0(singlePulse * compute5ASanctumPulseRatioV44(lv, 1));
        const ringCap = r0(singlePulse * compute5ASanctumPulseRatioV44(lv, br === 'R' ? 5 : 3));
        const mTail = tier >= 15 ? ' · 延长1.2秒 · 下次铸锤免费 · 接下来3次脉冲间隔0.4秒' : tier >= 10 ? ' · 延长1.2秒 · 下次铸锤免费' : tier >= 5 ? ' · 祝锤延长1.2秒' : '';
        return `合一圣环脉冲 ${ring1}～${ringCap} 魔伤（单锤${p1(compute5ASanctumPulseRatioV44(lv, 1))}）${mTail}`;
      }
      return `祝福光环独立倍率 ${p1(1.14 + 0.025 * lv)}（较无光环 +${Number((14 + 2.5 * lv).toFixed(1))}%）`;
    }
    case '5B': {
      const A = 1.12 + 0.026 * u;
      const armQ = Math.min(140, ctx.armor * 0.15) / 200;
      if (slot === 'P') return `盾击约 ${r0(ctx.shieldScalar * g * synP * A)} 物伤 + 1层裁决`;
      if (slot === 'Q') {
        const noStack = r0(ctx.shieldScalar * 1.45 * g * synQ * (1 + armQ) * A);
        const stack3 = r0(ctx.shieldScalar * 1.45 * g * synQ * (1 + 0.54 + armQ) * A);
        return `0层 ${noStack} ～ 3层裁决 ${stack3} 物伤`;
      }
      if (slot === 'T') {
        const mTail = tier >= 15
          ? (br === 'R' ? ' · +1裁决 · 100F冷却 · 12%圣盾/+8%全元抗' : ' · +1裁决 · 下次Q+16% · 12%圣盾/+8%全元抗')
          : tier >= 10
            ? (br === 'R' ? ' · +1裁决 · 冷却缩至100F' : ' · +1裁决 · 下次Q+16%破甲直伤')
            : tier >= 5
              ? ' · 施放+1层裁决'
              : '';
        return br === 'R'
          ? `荆棘盾反 ${r0((45 + ctx.shieldScalar * 0.85 + Math.min(180, ctx.armor * 0.22) + 6 * lv) * A)} 物伤(范围75%溅射)${mTail}`
          : `举盾3s护甲 +${p1(compute5BLeftArmorBonusPctV44(lv))}${mTail}`;
      }
      return `格挡加成后保底 ${p1(Math.min(0.75, 0.43 + 0.01 * lv))} · 光环倍率 ${p1(1.12 + 0.026 * lv)}`;
    }
    case '6A': {
      const B = (1 + 0.03 * u) * (ctx.awakened ? 1.25 : 1);
      if (slot === 'P') {
        const shot = r0((30 + 1.75 * L + 5.0 * lv + (br === 'R' ? 10 : 0) + ctx.spellFlat * 0.72) * ctx.casterIncMult * B);
        return br === 'R' ? `地雷单次 ${shot}×4脉冲` : `哨卫单发 ${shot}×10发`;
      }
      if (slot === 'Q') {
        if (br === 'R') return `先布雷，再引爆剩余脉冲伤害的 ${p1(0.85 * (1 + 0.04 * lv))}`;
        const hit = r0(ctx.spellScalar * 1.45 * g * synQ * (1 + 0.03 * u));
        return `基础直伤约 ${hit} · 每座哨卫额外 +12%`;
      }
      if (slot === 'T') {
        if (br === 'R') {
          const pen = Number(compute6AMinePenetrationPctV44(lv).toFixed(1));
          const mTail = tier >= 15 ? ' · 空场补1雷 · 80F锁首领 · 部署+18%' : tier >= 10 ? ' · 空场补1雷 · 80F锁首领' : tier >= 5 ? ' · 未满上限免费补布1雷' : '';
          return `在场诡雷引爆火穿 +${pen}%${mTail}`;
        }
        const ammo = compute6AReloadAmmoV44(lv, tier);
        const volPct = p1(compute6ASentryVolleyBonusV44(lv));
        const mTail = tier >= 15 ? ' · 80F锁首领 · 2.5s部署+18%' : tier >= 10 ? ' · 80F集火锁首领' : '';
        return `重装 ${ammo} 发弹药 + 下2发齐射 +${volPct}${mTail}`;
      }
      return `全体机关与引爆独立增伤 +${3 * lv}%`;
    }
    case '6B': {
      const uM = 1 + 0.025 * u;
      if (slot === 'P') return `爪击约 ${r0(ctx.weaponScalar * g * synP * uM)} 物伤 + 1聚气珠`;
      if (slot === 'Q') {
        const base = ctx.bootScalar * 1.45 * g * synQ * uM;
        const bonus = ctx.awakened ? 0.28 : 0.20;
        return `至少 ${requiredKickOrbs6BV48(br)} 珠可出踢 · 每实际消耗 1 珠 +${p1(bonus)} · 消耗 1～6 珠约 ${r0(base * (1 + bonus))}～${r0(base * (1 + 6 * bonus))} 火伤`;
      }
      if (slot === 'T') {
        const dodge = p1(compute6BDodgeBonusV44(lv));
        const mTail = tier >= 15 ? ' · +1珠 · 留珠+10% · 解冰缓且下次Q+15%' : tier >= 10 ? ' · +1珠 · 下次Q留珠+10%' : tier >= 5 ? ' · 立即+1聚气珠' : '';
        return `3 秒闪避 +${dodge}${mTail}`;
      }
      return `全武学 +${Number((2.5 * lv).toFixed(1))}% · 每珠保留率 ${p1(Math.min(0.85, (ctx.awakened ? 0.65 : 0.35) + 0.012 * lv))}`;
    }
    case '7A': {
      const uM = 1 + 0.028 * u;
      if (slot === 'P') return `单箭约 ${r0(ctx.weaponScalar * g * synP * uM)} 物伤（穿透2敌，+1瞄准层）`;
      if (slot === 'Q') {
        const perArrow = ctx.weaponScalar * 1.45 * g * synQ * uM;
        return br === 'R'
          ? `0层 ${r0(perArrow * 1.35)} ～ 3层瞄准 ${r0(perArrow * 2.1)} 物伤（单箭穿3）`
          : `5支箭×单箭 ${r0(perArrow)} 物伤（理论总伤 ${r0(perArrow * 5)}）`;
      }
      if (slot === 'T') {
        const resCut = Number(compute7APreyMarkResDebuffPctV44(lv, false).toFixed(2));
        const bossCut = Number(compute7APreyMarkResDebuffPctV44(lv, true).toFixed(2));
        const aimTxt = tier >= 5 || ctx.awakened ? ' · +1瞄准层' : '';
        const mTail = tier >= 15 ? ' · 阵亡6m跳传 · 印记下2次Q+8%暴击' : tier >= 10 ? ' · 阵亡6m跳传保余帧' : '';
        return `6s标记物元抗 -${resCut}%（首领 -${bossCut}%，不破免）${aimTxt}${mTail}`;
      }
      return `瞬发+1瞄准层 · 全射击独立增伤 +${Number((2.8 * lv).toFixed(1))}%`;
    }
    case '7B': {
      const uM = 1 + 0.028 * u;
      if (slot === 'P') return `单投约 ${r0(ctx.weaponScalar * g * synP * uM)} 物伤 + 1势能`;
      if (slot === 'Q') {
        const base = ctx.weaponScalar * 1.45 * g * synQ * uM;
        return `0势能 ${r0(base)} ～ 4势能 ${r0(base * 1.8)} 投掷物伤`;
      }
      if (slot === 'T') {
        const ret = p1(compute7BTetherRetentionBonusV44(lv));
        const m10 = br === 'R' ? '接斧增益+回8蓝' : '下次Q+1连锁';
        const mTail = tier >= 15 ? ` · +1势能 · ${m10} · 80F单体Q+16%` : tier >= 10 ? ` · +1势能 · ${m10}` : tier >= 5 ? ' · 立即+1势能' : '';
        return `接续3次投掷弹速+25% · 分裂/回程保持率 +${ret}${mTail}`;
      }
      return `瞬发+1势能 · 全投掷独立增伤 +${Number((2.8 * lv).toFixed(1))}%`;
    }
    case '8A': {
      const B = (1 + 0.03 * u) * (ctx.awakened ? 1.25 : 1);
      if (slot === 'P' || slot === 'Q') {
        const pulse = r0(((br === 'R' ? 42 + 1.6 * L + 4.2 * lv : 22 + 0.9 * L + 2.5 * lv) + ctx.spellFlat * 0.65) * ctx.casterIncMult * B);
        const elemTag = slot === 'P' ? '物理风伤' : '火焰火山伤';
        return `每0.6秒(15帧)脉冲 ${pulse} ${elemTag}（风火交叠×1.18，6秒共10次=${pulse * 10}）`;
      }
      if (slot === 'T') {
        const pBoost = p1(compute8AStormPulseBonusV44(lv));
        const mTail = tier >= 15
          ? ' · 延寿+25F(限1次) · 80F补3s互补场 · 场内14%减伤'
          : tier >= 10
            ? ' · 延寿+25F(限1次) · 80F单系补3s互补场'
            : tier >= 5
              ? ' · 在场领域+25F寿命(限1次)'
              : '';
        return `微聚敌人 + 在场领域下2次脉冲 +${pBoost}${mTail}`;
      }
      return `全体风场/火山脉冲与引爆独立增伤 +${3 * lv}%`;
    }
    case '8B': {
      const uM = 1 + 0.028 * u;
      if (slot === 'P') return `兽爪约 ${r0(ctx.clawScalar * g * synP * uM)} 物伤 + 1野性`;
      if (slot === 'Q') {
        if (br === 'R') {
          const armM = 1.58 + Math.min(150, ctx.armor * 0.16) / 180;
          const hit = r0(ctx.clawScalar * 1.45 * g * synQ * uM * armM);
          const quake = r0((20 + 1.85 * L + 3.2 * lv + Math.min(120, ctx.armor * 0.14)) * (1 + 0.025 * u));
          return `重掌 ${hit}(+碎甲18%易伤) + 震地余震 ${quake} · 回血 ${6 + Math.floor(1.2 * u)}`;
        }
        const perSeg = r0(ctx.clawScalar * 1.45 * g * synQ * 0.42 * uM);
        return `4连击×${perSeg}（总伤 ${perSeg * 4}）· 每段回血 ${6 + Math.floor(1.2 * u)}`;
      }
      if (slot === 'T') {
        const roar = p1(compute8BRoarAttackDebuffRatioV44(lv));
        const m10 = br === 'R' ? '16%护甲震地盾' : '兽爪攻速+14%';
        const mTail = tier >= 15 ? ` · +1野性回4%血 · ${m10} · 满野性Q免硬直` : tier >= 10 ? ` · +1野性回4%血 · ${m10}` : tier >= 5 ? ' · +1野性且回4%生命' : '';
        return `猛扑 ${r0(ctx.clawScalar * g * uM)} 物伤 + 2.5s咆哮降敌攻 ${roar}${mTail}`;
      }
      return `全变身 +${Number((2.8 * lv).toFixed(1))}% · 主攻每段回血 ${6 + Math.floor(1.2 * lv)}`;
    }
    case '8C': {
      const S = Math.max(0.65, (0.55 + 0.032 * (L - 1)) * (1 + 0.045 * q + 0.035 * u));
      const markM = computeHunterMarkFocusMultV44(p);
      if (slot === 'P') {
        const synGain = Math.min(9, Math.floor(hardSlot / 5) * 3);
        const synTail = synGain > 0 ? ` · 赋予奔袭 +${synGain}% 跨槽协同` : '';
        return `标记目标使兽群普攻与奔袭×${Number(markM.toFixed(3))}（+${Number(((markM - 1) * 100).toFixed(1))}%）${synTail}`;
      }
      if (slot === 'Q') {
        const wolfAtk = r0(27 * S);
        const packHit = r0(wolfAtk * 3 * (1 + 0.03 * u) * 1.3 * markM * synQ);
        return `单狼 ${r0(155 * S)}血/${wolfAtk}攻 · 3狼标记奔袭约 ${packHit} 物伤`;
      }
      if (slot === 'T') {
        const revPct = p1(compute8CReviveLifeRatioV44(lv));
        const healPct = p1(compute8CHealInjuredRatioV44(lv));
        const mTail = tier >= 15 ? ' · 22%减伤免控 · 100F双目标 · 全兽群2.5s+12%攻速' : tier >= 10 ? ' · 22%减伤免控 · 100F同时复苏/治疗2兽' : tier >= 5 ? ' · 2.5s获22%减伤与免控' : '';
        return `复苏至 ${revPct} 血 / 伤兽治疗 ${healPct} 生命${mTail}`;
      }
      return `全兽群攻血 +${Number((3.5 * lv).toFixed(1))}% · 奔袭集火 +${3 * lv}%`;
    }
  }
}

const T_SLOT_ALLOC_REASONS_V44: Readonly<Record<MasteryIdV4, string>> = {
  '1A': '每级提升折光直伤与感电帧；实际投入满5/10/15点依次解锁3层感电、-25F回12蓝与单目标Q+2折射。',
  '1B': '每级+0.45%异色穿抗（封顶14%）；实际投入满5/10/15点解锁零耗回8%蓝、Q子段+45%与-25F冰火临抗。',
  '2A': '每级+14亡灵治疗与+2.5%献祭爆破；5点减伤/+3骨，10点允许献祭魔像，15点零耗骨/白骨盾。',
  '2B': '每级+0.6%「疫源催化」增幅（封顶18%）；5点双尸、10点-25F毒火易伤、15点单首领返Q 45%蓝。',
  '2C': '每级+3.4逆咒毒底伤；5点每类DoT净2层、10点封首领4s闪现、15点净化结最高24%生命护盾。',
  '3A': '每级+1.1基础散热量（封顶58）；5点回10%蓝、10点稳态星体3脉冲+16%、15点可破例强解过载。',
  '3B': '每级扩聚怪半径与安全蓄热；5点减速秘法易伤、10点-25F首领安全补热、15点按热结14%熵盾。',
  '4A': '每级+1.5%招架率（16级满48%，超16级每级转+1.2%反击直伤）；5点+2怒延窗、10点首反延窗、15点免硬直且2s旋风-1怒。',
  '4B': '每级提升突进物伤与已损回血（4%～14%）；5点延流血1.8s、10点2.5s 15%减伤、15点<35%处决+18%并返Q 50%血耗。',
  '4C': '每级提升跳斩物伤与冲击减速（6%～18%）；5点落地+2怒、10点右缩蓄力/左扩横扫半径、15点跃击+30F护甲+25%免硬直。',
  '5A': '每级提升单次合一圣环脉冲倍率；5点祝锤恢复+30F寿命、10点-25F且下次P零蓝、15点接续3次脉冲缩至10F。',
  '5B': '左系每级+1%举盾护甲，右系每级+6荆棘盾反底伤；5点+1裁决、10点左Q+16%/右-25F、15点12%生命圣盾与+8%全元素抗。',
  '5C': '每级多恢复最大生命的 0.4%，最高 22%。投入 5 点解咒并缩短冷却，10 点提高最大抗性，15 点获得音节，净化成功后强化下次圣歌齐奏。',
  '6A': '左系每2级+1装弹且每级+0.8%下2发齐射，右系每级+0.5%诡雷火穿；5点+2弹/空场补雷、10点-20F锁首领、15点部署+18%。',
  '6B': '每级+0.7%凝神闪避（基础10%）；5点+1聚气球、10点下次Q留珠率+10%（必耗1球）、15点解冰缓减速且下次踢击+15%。',
  '6C': '每级+4.2心智震爆秘法底伤；5点净2层毒血+2死印、10点首领4s心智迷乱、15点4s免冰缓且闪避+12%。',
  '7A': '每级提升6s印记降抗（-8%～-20%，不破免，首领折半）；5点额外+1瞄准层、10点阵亡6m跳传保余帧、15点对印记下2次Q+8%暴击。',
  '7B': '每级+0.6%接续3次投掷分裂/回程保持率（封顶+16%）；5点+1势能、10点左+1链/右接斧回8蓝、15点-20F且单体Q+16%专注。',
  '8A': '每级+0.7%在场领域下2次脉冲增幅（封顶18%）；5点单场限1次+25F延寿、10点-20F单系补3s互补场、15点身处场内14%减伤。',
  '8B': '每级提升猛扑物伤与咆哮降敌攻（5%～14%）；5点+1野性回4%血、10点狼+14%兽爪攻速/熊16%护甲震地盾、15点满野性Q免硬直。',
  '8C': '每级提升倒地复苏血量（85%～100%）与伤兽治疗（20%+0.7%/级）；5点22%减伤免控、10点-25F双目标、15点全兽群+12%攻速。',
};

function classifySlotAllocationV43(masteryId: MasteryIdV4, slot: PrimarySlotIdV4): {
  badge: string;
  tone: string;
  reason: string;
} {
  if (slot === 'Q') {
    return { badge: '★主加优先', tone: 'text-amber-300 border-amber-500/70 bg-amber-950/60', reason: '核心输出/统御主技能，每点直接放大主力伤害或召唤强度，优先投满。' };
  }
  if (slot === 'U') {
    return { badge: '▲副加核心', tone: 'text-emerald-300 border-emerald-600/70 bg-emerald-950/50', reason: '提供全局独立乘区或关键生存上限，主攻成型后优先补高。' };
  }
  if (slot === 'P') {
    if (['2B', '5A', '6A', '8A'].includes(masteryId)) {
      return { badge: '★双核主加', tone: 'text-amber-300 border-amber-500/70 bg-amber-950/60', reason: '持续物/剧毒底伤随每级直线增长，与主攻并列主力加点。' };
    }
    if (masteryId === '8C') {
      return { badge: '▲印记协同', tone: 'text-sky-300 border-sky-600/60 bg-sky-950/50', reason: '每级+0.5%兽群集火增幅（Lv.25封顶+30%），且每投入满5/10/15点给群兽奔袭+3%/6%/9%协同。' };
    }
    return { badge: '▲副加协同', tone: 'text-sky-300 border-sky-600/60 bg-sky-950/50', reason: '每级+5.5%起手基准倍率，且每投入满5/10/15点给主攻+3%/6%/9%协同增伤。' };
  }
  return {
    badge: '◆5/10/15阶',
    tone: 'text-purple-200 border-purple-500/70 bg-purple-950/50',
    reason: T_SLOT_ALLOC_REASONS_V44[masteryId],
  };
}

export function buildSlotPointPreviewV43(
  ctx: SkillEvalContextV43,
  slot: PrimarySlotIdV4,
  curEffLevel: number,
  canAddPointsCount: number,
): SlotPointPreviewV43 {
  const meta = classifySlotAllocationV43(ctx.masteryId, slot);
  const atCur = evalSlotAtLevelV43(ctx, slot, curEffLevel, 0);
  const lv1 = Math.min(40, curEffLevel + 1);
  const lv2 = Math.min(40, curEffLevel + 2);
  const slotCap = slot === 'P' || slot === 'Q' ? 25 : slot === 'T' ? 20 : 15;
  const curHard = ctx.hardRanks[slot] ?? 0;
  const atPlus1 = canAddPointsCount >= 1 && curHard < slotCap && (lv1 > curEffLevel || curHard < 15)
    ? evalSlotAtLevelV43(ctx, slot, lv1, 1)
    : '已达等级/投入上限';
  const atPlus2 = canAddPointsCount >= 2 && curHard + 1 < slotCap && (lv2 > lv1 || curHard + 1 < 15)
    ? evalSlotAtLevelV43(ctx, slot, lv2, 2)
    : '已达等级/投入上限';
  const noScale = atCur === atPlus1;
  const diffHint = noScale
    ? '提示：当前继续+1/+2点不会改变连续数值（或尚未跨过投入点数里程碑），建议按构筑倾向分配。'
    : meta.reason;
  return {
    allocBadge: meta.badge,
    allocTone: meta.tone,
    allocReason: meta.reason,
    atCur,
    atPlus1,
    atPlus2,
    diffHint,
  };
}

export function renderWikiSkillPointTableHtmlV43(m: MasteryDefinitionV4): string {
  const ctx = createWikiBaselineContextV43(m.masteryId);
  const orderOrder: PrimarySlotIdV4[] = ['P', 'Q', 'T', 'U'];
  const slotRoleKey: Record<PrimarySlotIdV4, string> = { P: '[6]起手', Q: '[7]主攻', T: '[5]战术', U: '[8]终极' };
  const rowsHtml = orderOrder
    .map((slot) => {
      const s = m.slots[slot];
      const prev = buildSlotPointPreviewV43(ctx, slot, 1, 2);
      return `<tr class="align-top">
        <td class="p-1.5 border-t border-stone-800 font-semibold text-amber-200 whitespace-nowrap">${esc(slotRoleKey[slot])} · ${esc(s.label)}<div class="text-[10px] text-[#b8a586] font-normal">${esc(skillRoles[m.masteryId][slot])}</div></td>
        <td class="p-1.5 border-t border-stone-800 text-[#e5d6bd]">${esc(prev.atCur)}</td>
        <td class="p-1.5 border-t border-stone-800 text-emerald-200">${esc(prev.atPlus1)}</td>
        <td class="p-1.5 border-t border-stone-800 text-sky-200">${esc(prev.atPlus2)}</td>
        <td class="p-1.5 border-t border-stone-800 text-[#cbb894]"><span class="font-bold text-amber-300">${esc(prev.allocBadge)}</span> · ${esc(prev.allocReason)}</td>
      </tr>`;
    })
    .join('');

  return `<div class="mt-2 mb-2 p-2 rounded bg-[#1a140e] border border-amber-700/50 text-[11px] space-y-1.5">
    <div class="text-amber-200 font-bold">🧭 ${esc(MASTERY_ALLOC_ORDER_ZH_V43[m.masteryId])}</div>
    <div class="text-[10px] text-[#b8a586]">下表以角色 Lv.20、对应载体基础底伤 100（盾/靴/爪 105～110，护甲 420）为直观基准对比 <strong class="text-[#ead7b7]">1级（0点） → +1点（2级） → +2点（3级）</strong> 的实际数值变化；角色面板中会按你当前穿戴装备实时折算。</div>
    <div class="overflow-x-auto">
      <table class="text-[11px] w-full">
        <thead>
          <tr class="text-amber-100/90 bg-black/40">
            <th class="p-1.5 text-left">技能与槽位</th>
            <th class="p-1.5 text-left">1级（0投入）基准</th>
            <th class="p-1.5 text-left">+1点（Lv.2）效果</th>
            <th class="p-1.5 text-left">+2点（Lv.3）效果</th>
            <th class="p-1.5 text-left">加点收益与推荐点法</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  </div>`;
}
