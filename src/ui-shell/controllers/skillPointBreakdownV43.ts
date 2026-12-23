/**
 * PerpetualDusk V4.4 (`v4.4.0.5`) · Concrete Skill Damage & +1/+2 Point Differential Breakdown
 * Provides exact live-character and Wiki-baseline numbers at Current / +1 Point / +2 Points
 * plus per-slot allocation priority badges across all 18 primary masteries (`1A..8C`),
 * including V4.4-M05 `1A..3B` `T [5]` continuous + `◆5/◆10/◆15` milestones and `8C-P` continuous scaling.
 */

import type { MasteryDefinitionV4, MasteryIdV4, PrimarySlotIdV4 } from '../../core-sim/v4/contracts';
import {
  compute1AShockDurationFramesV44,
  compute1BPhasePenetrationPctV44,
  compute2ABoneRecastHealV44,
  compute2ASacrificeBlastScaleV44,
  compute2BBlightCatalystBonusV44,
  compute3AThermalTrimBaseV44,
  compute3BPullRadiusV44,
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
    spellFlat: Math.max(0, Number(st?.v41SpellAddedFlatSum || 0)),
    casterIncMult: casterMult,
    shieldScalar: bRaw * edMult,
    bootScalar: kRaw * bootMult,
    clawScalar: cRaw * clawMult,
    armor: Math.max(0, Number(st?.armor || 0)),
    isBaselineSample: false,
  };
}

export const MASTERY_ALLOC_ORDER_ZH_V43: Record<MasteryIdV4, string> = {
  '1A': '推荐加点：主加 [7]连弧释放(Q) → 副加 [8]秘术法盾(U) → [5]导雷折光(T)按5/10/15硬点拿3层感电、-25F回12蓝与单目标+2折射 → [6]电弧(P)凑5/10/15协同。',
  '1B': '推荐加点：主加 [7]塑能释放(Q) → 副加 [8]双极强化(U) → [5]调相矩阵(T)每级+0.45%异色穿抗且5/10/15硬点开零耗回蓝、子段+45%与冰火临抗 → [6](P)凑协同。',
  '2A': '推荐加点：优先对点 [7]补员与号令(Q) 与 [8]主从保护(U) → [5]白骨重铸/骸骨献祭(T，0点可献祭骷髅，5点减伤/多返骨，10点献祭魔像，15点零耗骨/白骨盾) → [6]1点产骨。',
  '2B': '推荐加点：双核主加 [7]毒雾与遗骸爆破(Q) 与 [6]施毒与造尸(P) → 副加 [8]瘟疫强化(U) 与 [5]补充媒介(T，4s疫源催化增伤+5点双尸/10点毒火易伤/15点首领返蓝)。',
  '3A': '推荐加点：双核优先 [7]星轨释放(Q) 与 [8]轨道星体(U) → [5]校温散热(T，每级+1.1散热，5点回10%蓝、10点星体脉冲+16%、15点强解过载) → 补 [6](P)协同。',
  '3B': '推荐加点：主加 [7]奇点坍缩(Q) → 副加 [8]熵盾转化(U) → [5]引力牵引(T，扩聚怪半径与安全蓄热，5点减速秘法易伤、10点首领补热-25F、15点前置熵盾) 与 [6](P)。',
  '4A': '推荐加点：主加 [7]旋风斩(Q) → 副加 [8]狂战怒吼(U，全近战+2.5%/级) 与 [6]双刃连击(P) → [5]双刃招架(T)补至有效16级拿满48%招架上限。',
  '4B': '推荐加点：主加 [7]舍身重斩(Q) 与 [8]血誓壁垒(U，全伤+2.8%/级+吸血/血盾成长) → 副加 [6]嗜血猛击(P，流血底伤+协同) → [5]追击(T)点1点即可。',
  '4C': '推荐加点：主加 [7]裂地重击(Q，直伤+余震双成长) → 副加 [8]巨力战吼(U，全伤+2.8%/级+右分支蓄力提速) 与 [6]横扫(P) → [5]跃击(T)点1点即可。',
  '5A': '推荐加点：优先主加 [6]铸造祝锤(P，每锤脉冲底伤+6.5/级，12帧高频脉冲) 与 [7]圣锤操控(Q，直伤+引爆余伤) → 副加 [8]圣光祝福(U，光环+2.5%/级) → [5]移阵(T)点1点即可。',
  '5B': '推荐加点：主加 [7]圣盾裁决(Q) 与 [8]荆棘圣印(U，+1%/级格挡率与+2.6%/级全盾伤光环) → 副加 [6]圣盾猛击(P) → [5]坚壁防护(T)左分支1点、右分支盾反可副加。',
  '6A': '推荐加点：优先主加 [6]布设机关(P，机关单发底伤+5.0/级，布设速度只读机关部署速度) 与 [7]激发引爆(Q) → 副加 [8]机关阵列(U，全局+3%/级) → [5]重装(T)左分支凑偶数级加弹药、右分支1点。',
  '6B': '推荐加点：主加 [7]战靴踢击(Q) 与 [8]护体气劲(U，全伤+2.5%/级+每级+1.2%留珠率) → 副加 [6]虎爪聚气(P)凑协同 → [5]步法(T)点1点即可。',
  '7A': '推荐加点：主加 [7]天羽齐射(Q) → 副加 [8]风弦专注(U，全射击独立+2.8%/级) 与 [6]穿云箭(P，单箭伤害+每5硬点+3%协同) → [5]猎物印记(T)凑到有效5级拿“+1瞄准层”即可，超过5级无需再投。',
  '7B': '推荐加点：主加 [7]分裂/回旋主攻(Q) → 副加 [8]破空惯性(U，全投掷+2.8%/级) 与 [6]快速投掷(P) → [5]引索(T)点1点即可。',
  '8A': '推荐加点：双核主加 [7]火山地裂(Q，火焰脉冲) 与 [6]龙卷风径(P，物理风脉冲，风火交叠×1.18) → 副加 [8]自然苏醒(U，全灾变+3%/级) → [5]灾变迁跃(T)点1点移场即可。',
  '8B': '推荐加点：主加 [7]狂狼连袭/裂地熊震(Q) 与 [8]兽魂常驻(U，全变身+2.8%/级+每段击回成长) → 副加 [6]兽爪(P)凑协同 → [5]猛扑(T)点1点即可。',
  '8C': '推荐加点：优先对点 [7]群兽奔袭(Q，+4.5%/级兽群攻血) 与 [8]兽群同心(U，+3.5%/级兽群攻血+3%集火) → 副加 [6]猎手印记(P，18%～30%集火+5/10/15硬点+3%/6%/9%协同)！',
};

function synMult(otherHard: number): number {
  return 1 + Math.min(9, Math.floor(Math.max(0, otherHard) / 5) * 3) / 100;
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
  const synP = synMult(ctx.hardRanks.Q);
  const synQ = synMult(slot === 'P' ? hardSlot : ctx.hardRanks.P);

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
        const stacks = hardSlot >= 5 ? 3 : 2;
        const mTail = hardSlot >= 15 ? ' · 125F回12蓝 · 单体Q+2折射' : hardSlot >= 10 ? ' · 125F回12蓝' : '';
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
        const mTail = hardSlot >= 15
          ? ' · 0耗回8%蓝 · 子段+45% · 100F+8%冰火抗'
          : hardSlot >= 10
            ? ' · 0耗回8%蓝 · 下次Q子段+45%'
            : hardSlot >= 5
              ? ' · 0耗回8%蓝'
              : '';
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
        const mTail = hardSlot >= 15
          ? (br === 'R' ? ' · 可献祭魔像返50%蓝+14%白骨盾' : ' · 可献祭魔像+下次Q零耗骨')
          : hardSlot >= 10
            ? ' · 18%减伤/+3骨 · 可献祭魔像'
            : hardSlot >= 5
              ? ' · 18%减伤 / 献祭+3骨'
              : '';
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
        return br === 'L'
          ? `直伤 ${hit} + 引爆余毒×${p1(0.85 * (1.35 + 0.03 * lv + 0.025 * u))}`
          : `直伤 ${hit} + 尸爆 ${r0((48 + 4.4 * L + 4.5 * lv) * uM)}`;
      }
      if (slot === 'T') {
        const catPct = Number((compute2BBlightCatalystBonusV44(lv) * 100).toFixed(1));
        const corpseCnt = hardSlot >= 5 ? '2' : (ctx.awakened ? '1～2' : '1');
        const mTail = hardSlot >= 15
          ? ' · 100F+10%毒火易伤 · 首领返Q 45%蓝'
          : hardSlot >= 10
            ? ' · 100F+10%/5%毒火易伤'
            : '';
        return `造 ${corpseCnt} 尸 + 4s疫源催化下次Q +${catPct}%${mTail}`;
      }
      return `全毒直伤/毒雾/尸爆 +${Number((2.5 * lv).toFixed(1))}%`;
    }
    case '3A': {
      const uM = 1 + 0.02 * u;
      if (slot === 'P') return `约 ${r0(ctx.spellScalar * g * synP)} 魔法伤 + 22热量`;
      if (slot === 'Q') {
        const base = ctx.spellScalar * 1.45 * g * synQ * uM;
        return br === 'R' ? `常规 ${r0(base)} / 过载 ${r0(base * 2.35)}` : `常规 ${r0(base)} / 控温区 ${r0(base * 1.28)}`;
      }
      if (slot === 'T') {
        const diss = Number(compute3AThermalTrimBaseV44(lv).toFixed(1));
        const mTail = hardSlot >= 15
          ? ' · 回10%蓝 · 稳态3脉冲+16% · 可强解过载'
          : hardSlot >= 10
            ? ' · 回10%蓝 · 稳态星体3脉冲+16%'
            : hardSlot >= 5
              ? ' · 回流10%可用魔力'
              : '';
        return `基础散热 ${diss} 点${mTail}`;
      }
      const pulse = r0((24 + 1.15 * L + 4.5 * lv) * ctx.casterIncMult);
      return `单星每0.6秒 ${pulse} 伤(最多3颗) · 主攻 +${2 * lv}%`;
    }
    case '3B': {
      const uM = 1 + 0.025 * u;
      if (slot === 'P') return `约 ${r0(ctx.spellScalar * g * synP * uM)} 魔法伤 + 28热量`;
      if (slot === 'Q') {
        const base = ctx.spellScalar * 1.45 * g * synQ * uM;
        const maxM = br === 'R' ? 2.45 : 1.225;
        return `空热 ${r0(base)} ～ 蓄热 ${r0(base * maxM)} 魔伤`;
      }
      if (slot === 'T') {
        const rad = Number(compute3BPullRadiusV44(lv).toFixed(2));
        const safeHeat = Number(Math.min(98, 15 + 0.5 * (lv - 1)).toFixed(1));
        const mTail = hardSlot >= 15
          ? ' · 减速+8%秘法易伤 · 115F首领补热 · 14%熵盾'
          : hardSlot >= 10
            ? ' · 减速+8%秘法易伤 · 115F首领安全+10热'
            : hardSlot >= 5
              ? ' · 2.5s减速+8%/4%秘法易伤'
              : '';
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
      if (slot === 'T') return `反击 ${r0(ctx.weaponScalar * g * uM)} 物伤 · 招架率 ${p1(Math.min(0.48, 0.25 + 0.015 * lv))}`;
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
      if (slot === 'T') return `突进约 ${r0(ctx.weaponScalar * g * uM)} 物伤（位移无等级成长）`;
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
      if (slot === 'T') return `跳斩约 ${r0(ctx.weaponScalar * g * uM)} 物伤（位移固定）`;
      return `全重武 +${Number((2.8 * lv).toFixed(1))}% · 右分支蓄力帧 ${Math.max(4, Math.ceil(14 / (1.15 + 0.01 * lv)))}F`;
    }
    case '5A': {
      const A = (1.14 + 0.025 * u) * (ctx.awakened ? 1.22 : 1);
      if (slot === 'P') {
        const pulse = r0((40 + 2.55 * L + 6.5 * lv + ctx.spellFlat * 1.0) * ctx.casterIncMult * A);
        return `单锤每0.48秒(12帧) ${pulse} 魔伤（上限${br === 'R' ? 5 : 3}锤）`;
      }
      if (slot === 'Q') return `直伤 ${r0(ctx.spellScalar * 1.45 * g * synQ * A)}${br === 'R' ? '' : ' + 引爆在场祝锤75%余伤'}`;
      if (slot === 'T') return '瞬发平移在场祝锤（固定机制，不随等级提升）';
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
        return br === 'R'
          ? `荆棘盾反 ${r0((45 + ctx.shieldScalar * 0.85 + Math.min(180, ctx.armor * 0.22) + 6 * lv) * A)} 物伤(范围75%溅射)`
          : '举盾防护姿态（左/默认固定效果，右分支转为荆棘盾反）';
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
        const hit = r0(ctx.spellScalar * 1.45 * g * synQ * B);
        return br === 'R' ? `直伤 ${hit} + 引爆地雷×${p1(0.85 * (1 + 0.04 * lv))}` : `直伤 ${hit}（5哨卫时 ${r0(hit * 1.6)}）`;
      }
      if (slot === 'T') return br === 'R' ? '搬动在场地雷（固定效果）' : `为哨卫重装 ${10 + Math.floor(lv / 2)} 发弹药`;
      return `全体机关与引爆独立增伤 +${3 * lv}%`;
    }
    case '6B': {
      const uM = 1 + 0.025 * u;
      if (slot === 'P') return `爪击约 ${r0(ctx.weaponScalar * g * synP * uM)} 物伤 + 1聚气珠`;
      if (slot === 'Q') {
        const p2 = r0(ctx.bootScalar * 1.45 * g * synQ * 1.4 * uM);
        const p6 = r0(ctx.bootScalar * 1.45 * g * synQ * 2.2 * uM);
        return `2珠踢击 ${p2} ～ 6珠满踢 ${p6} 火伤`;
      }
      if (slot === 'T') return '调整武学步法（固定机制，不随等级变化）';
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
        return lv >= 5 || ctx.awakened
          ? '标记降抗 + 齐射集火 + 额外获得 1 层瞄准（已达5级满效）'
          : `标记降抗 + 齐射集火（再升 ${5 - lv} 级至Lv.5解锁“额外+1瞄准层”）`;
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
      if (slot === 'T') return '引索修正飞行路线（固定效果，不随等级变化）';
      return `瞬发+1势能 · 全投掷独立增伤 +${Number((2.8 * lv).toFixed(1))}%`;
    }
    case '8A': {
      const B = (1 + 0.03 * u) * (ctx.awakened ? 1.25 : 1);
      if (slot === 'P' || slot === 'Q') {
        const pulse = r0(((br === 'R' ? 42 + 1.6 * L + 4.2 * lv : 22 + 0.9 * L + 2.5 * lv) + ctx.spellFlat * 0.65) * ctx.casterIncMult * B);
        const elemTag = slot === 'P' ? '物理风伤' : '火焰火山伤';
        return `每0.6秒(15帧)脉冲 ${pulse} ${elemTag}（风火交叠×1.18，6秒共10次=${pulse * 10}）`;
      }
      if (slot === 'T') return '瞬发平移现有灾变领域（固定效果，不随等级变化）';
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
      if (slot === 'T') return `猛扑约 ${r0(ctx.clawScalar * g * uM)} 变身物伤（突进固定）`;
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
      if (slot === 'T') return '复活1只野兽至 85% 生命（固定比例，加点不提升）';
      return `全兽群攻血 +${Number((3.5 * lv).toFixed(1))}% · 奔袭集火 +${3 * lv}%`;
    }
  }
}

function classifySlotAllocationV43(masteryId: MasteryIdV4, slot: PrimarySlotIdV4, branch: 'none' | 'L' | 'R'): {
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
      return { badge: '▲印记协同', tone: 'text-sky-300 border-sky-600/60 bg-sky-950/50', reason: '每级+0.5%兽群集火增幅（Lv.25封顶+30%），且每满5/10/15硬点给群兽奔袭+3%/6%/9%协同。' };
    }
    return { badge: '▲副加协同', tone: 'text-sky-300 border-sky-600/60 bg-sky-950/50', reason: '每级+5.5%起手基准倍率，且每满5/10/15硬点给主攻+3%/6%/9%协同增伤。' };
  }
  if (masteryId === '1A') {
    return { badge: '◆5/10/15阶', tone: 'text-purple-200 border-purple-500/70 bg-purple-950/50', reason: '每级提升折光直伤与感电帧；满5/10/15硬点依次解锁3层感电、-25F回12蓝与单目标Q+2折射。' };
  }
  if (masteryId === '1B') {
    return { badge: '◆5/10/15阶', tone: 'text-purple-200 border-purple-500/70 bg-purple-950/50', reason: '每级+0.45%异色穿抗（封顶14%）；满5/10/15硬点解锁零耗回8%蓝、Q子段+45%与-25F冰火临抗。' };
  }
  if (masteryId === '2A') {
    return { badge: '◆5/10/15阶', tone: 'text-purple-200 border-purple-500/70 bg-purple-950/50', reason: '每级+14亡灵治疗与+2.5%献祭爆破；5点减伤/+3骨，10点允许献祭魔像，15点零耗骨/白骨盾。' };
  }
  if (masteryId === '2B') {
    return { badge: '◆5/10/15阶', tone: 'text-purple-200 border-purple-500/70 bg-purple-950/50', reason: '每级+0.6%「疫源催化」增幅（封顶18%）；5点双尸、10点-25F毒火易伤、15点单首领返Q 45%蓝。' };
  }
  if (masteryId === '3A') {
    return { badge: '◆5/10/15阶', tone: 'text-purple-200 border-purple-500/70 bg-purple-950/50', reason: '每级+1.1基础散热量（封顶58）；5点回10%蓝、10点稳态星体3脉冲+16%、15点可破例强解过载。' };
  }
  if (masteryId === '3B') {
    return { badge: '◆5/10/15阶', tone: 'text-purple-200 border-purple-500/70 bg-purple-950/50', reason: '每级扩聚怪半径与安全蓄热；5点减速秘法易伤、10点-25F首领安全补热、15点按热结14%熵盾。' };
  }
  if (masteryId === '7A') {
    return { badge: '◆5级阈值', tone: 'text-purple-200 border-purple-500/70 bg-purple-950/50', reason: '1～4级仅标记降抗；有效5级质变额外+1瞄准层，到5级后无需再投。' };
  }
  if (masteryId === '4A') {
    return { badge: '▲补满招架', tone: 'text-sky-300 border-sky-600/60 bg-sky-950/50', reason: '每级+1.5%武器招架率，有效16级达48%招架封顶。' };
  }
  if (masteryId === '5B' && branch === 'R') {
    return { badge: '▲右系副加', tone: 'text-sky-300 border-sky-600/60 bg-sky-950/50', reason: '右分支下融合盾击底伤×85%+每级+6荆棘盾反基础物伤并吃光环放大。' };
  }
  if (masteryId === '6A' && branch !== 'R') {
    return { badge: '◆偶数级+弹', tone: 'text-purple-200 border-purple-500/70 bg-purple-950/50', reason: '每2级有效等级为哨卫多装填1发弹药（2/4/6…级生效）。' };
  }
  return { badge: '●1点即可', tone: 'text-stone-300 border-stone-600 bg-stone-900/80', reason: '功能/位移技能，+1点与+2点无核心机制提升，留1点省下技能点给主攻与终极。' };
}

export function buildSlotPointPreviewV43(
  ctx: SkillEvalContextV43,
  slot: PrimarySlotIdV4,
  curEffLevel: number,
  canAddPointsCount: number,
): SlotPointPreviewV43 {
  const meta = classifySlotAllocationV43(ctx.masteryId, slot, ctx.branch);
  const atCur = evalSlotAtLevelV43(ctx, slot, curEffLevel, 0);
  const lv1 = Math.min(40, curEffLevel + 1);
  const lv2 = Math.min(40, curEffLevel + 2);
  const atPlus1 = canAddPointsCount >= 1 && (lv1 > curEffLevel || (ctx.hardRanks[slot] ?? 0) < 15)
    ? evalSlotAtLevelV43(ctx, slot, lv1, 1)
    : '已达等级/投入上限';
  const atPlus2 = canAddPointsCount >= 2 && (lv2 > lv1 || (ctx.hardRanks[slot] ?? 0) + 1 < 15)
    ? evalSlotAtLevelV43(ctx, slot, lv2, 2)
    : '已达等级/投入上限';
  const noScale = atCur === atPlus1;
  const diffHint = noScale
    ? '提示：当前继续+1/+2点不会改变数值（或尚未跨过阈值），建议优先投资主攻/终极。'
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
