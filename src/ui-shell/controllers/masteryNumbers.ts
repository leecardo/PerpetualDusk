import type { InheritanceOptionSpecV4, MasteryDefinitionV4, ResonanceOptionSpecV4, TransmutationChannelSpecV4 } from '../../core-sim/v4/contracts';
import { skillLevelGrowthMultiplierV4 } from '../../core-sim/v4/progression/skillPools';
import { evaluateDifferentiatedResonanceV44, RESONANCE_PROFILES_BY_ID_V44 } from '../../core-sim/v4/masteries/secondaryAndKeystone/resonanceProfilesV44';
import { resonanceContinuousScaleV4 } from '../../core-sim/v4/masteries/secondaryAndKeystone/secondaryResonanceAndTransmute';
import { inheritanceContinuousFactorV4 } from '../../core-sim/v4/masteries/secondaryAndKeystone/secondaryInheritanceRuntime';
import { ELEMENT_LABELS_ZH_V41 as elements, escHtmlV41 as esc } from './v41ItemFormatterZh';
import { renderWikiSkillPointTableHtmlV43 } from './skillPointBreakdownV43';

const num = (n: number) => String(Number(n.toFixed(4)));
const pct = (n: number) => `${num(n * 100)}%`;
const levels = Array.from({ length: 15 }, (_, i) => i + 1);
const table = (headers: string[], rows: string[][]) => `<div class="overflow-x-auto"><table class="text-[11px] w-full"><thead><tr>${headers.map(h => `<th class="p-1 text-left">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(cell => `<td class="p-1 border-t border-stone-800">${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const detail = (key: string, title: string, html: string) => `<details data-detail-key="${esc(key)}"><summary class="cursor-pointer text-sky-200">${esc(title)}</summary>${html}</details>`;
// 对照各主专精最新 V4.4 runtime handler；持续物、召唤与即时技能不套用通用伤害成长表。
const primaryFormulas: Record<string, string> = {
  '1A': '动作倍率×(1+0.025u)。U法盾=min(65%,38%+1.5%u)；T加2层感电，t≥6加3层。右分支Q路线再×1.25，放电原始值=感电层数×(18+2.2L+1.8q)×(1+0.025u)；左分支Q多1连锁并少1动作帧（最低6帧）。',
  '1B': '动作倍率×(1+0.025u)，右分支再×1.38；左分支交替元素返还实付法力的min(40%,25%+1%u)。Q左分支追加(26+2L+1.8q)×(1+0.025u)火伤；右分支冰爆为(28+2.2L+2.4q)×(1+0.025u)，点燃每秒底值为(22+1.8L+1.6q)×(1+0.025u)，持续100帧、持续伤害倍率1.35；觉醒对精英/首领上述追加值×1.30。T没有独立逐级系数。',
  '2A': '召唤质量S=max(0.65,(0.55+0.032(L−1))×(1+0.045q+0.035u))。Q召唤守卫生命190S/攻击21S、法师105S/30S、战士105S/21S（均round），占用2/2/1容量；右分支只召1只占6容量的魔像，质量再×(1+min(0.72,max(0,容量−6)×0.12))，生命320S、攻击50S。T默认回复round(65+14t+2L)同伴生命；主动献祭替换为round(110S)物伤，魔像220S，需T硬点≥12或觉醒。满编Q路线×1.1×(1+0.025u)，觉醒1.1改1.35；其余动作×(1+0.02u)。',
  '2B': '动作倍率×(1+0.025u)。P毒每秒底值=(22+2.2L+2.4p)×(1+0.025u)，持续125帧，左分支持续倍率1.55、其余1.15，觉醒且单首领底值×1.25。左Q消耗75%剩余未增幅毒底值，提取效率85%，加法增伤35%+3%q+2.5%u；其他Q追加(48+4.4L+4.5q)×(1+0.025u)毒伤。T造1尸，觉醒且单首领造2尸，不随t增加。',
  '3A': 'P产热22，Q通常产热12；产热受装备产热效率影响。Q倍率×(1+0.02u)，热量35～75再×1.28且少2动作/前摇帧（最低6/2）。右分支热量≥85时Q×2.35、觉醒再×1.22，热量置20并锁35帧。U星轨每次脉冲底值24+1.15L+4.5u，15帧一次、持续175帧、最多3个。T降热30×(1+散热效率)，觉醒且散热后热量35～75追加42+2L魔伤；不随t增加。',
  '3B': '动作倍率×(1+0.025u)。P产热28、T产热15，受装备产热效率影响。Q左/未分支消耗至多30热量，右分支消耗全部；路线再×(1+消耗热量÷100×系数)，系数左0.75/右1.45；觉醒打精英/首领再×1.25。Q护盾=round((消耗热量×1.4+实付法力×1.2)×(1+0.04u))，累计不超过最大生命。',
  '4A': '动作倍率×(1+0.025u)，左右手交替。T招架=min(48%,25%+1.5%t)。Q消耗4怒气；右分支4段、每段权重0.34，其余2段、每段0.68；左分支Q路线再×1.28，其他非T动作×1.20。P命中+2怒气；觉醒Q首段+1怒气。',
  '4B': '动作倍率×(1+0.028u)。Q实际支付max(10,floor(当前生命×8%))且不可付死，支付成功路线再×(1+min(0.65,实付生命÷120))，失败×0.7；右分支支付后生命<45%时护盾+实付生命×(1.4+0.05u)，上限35%生命。P回复round((左22/其余14)×(1+0.03u))，流血每秒底值(22+2L+2p)×(1+0.025u)，持续125帧、倍率1.25。实付成功Q提取60%剩余流血底值，效率75%（觉醒95%），加法增伤35%+3%u。T无独立逐级系数。',
  '4C': '动作倍率×(1+0.028u)。非右Q消耗2怒气、路线再×1.25，前摇5帧/动作11帧；右Q消耗3怒气，基础蓄力14帧/挥击12帧，蓄力速度=0.15+0.01u，完成第3阶段路线再×2.25，蓄力帧=max(4,ceil(14÷(1.15+0.01u)))。右分支或觉醒Q余震=(24+主手物理底伤×0.52+5q+2.2L)×(1+0.025u)。T命中移动到目标，不随t增加距离。',
  '5A': 'U首次保留20%最大法力；光环倍率A=1.14+0.025u，觉醒倍率1.22。P祝锤脉冲底值=(40+2.55L+6.5p+法术魔法点伤×1.0)×魔法加法增伤倍率×A×觉醒倍率（继承阶段3转伤），每12帧一次（0.48秒）；右分支5锤/200帧，其余3锤/125帧。非右Q回收剩余脉冲潜力的75%（觉醒85%）；Q动作也乘A及觉醒倍率。T只搬动锤子，不重置计时；T无独立逐级系数。',
  '5B': 'U首次保留20%最大法力，格挡=min(75%,max(现有格挡,35%)+8%+1%u)；光环倍率A=1.12+0.026u，所有攻击用独立盾底。Q路线×(1+0.18×消耗裁决层数+min(140,护甲×0.15)÷200)×A（934护甲吃满），非右觉醒再×1.22并加round(32+护甲×0.04)护盾（上限40%生命）。右T原始物伤=round((45+min(180,护甲×0.22)+6t)×A)（819护甲吃满），觉醒另加60护盾，上限40%生命。P命中+1裁决。',
  '6A': 'U倍率B=1+0.03u，觉醒倍率1.25；布设与引爆动作仅读「机关部署速度」（基础14帧，最低5帧）。P机关脉冲底值=(30+1.75L+5.0p+右分支10+对应元素法术点伤×0.72)×对应元素加法增伤倍率×B×觉醒倍率（继承阶段3转伤）；左哨卫12帧/次、10弹、180帧，右地雷20帧/次、4弹、160帧。T给哨卫装填10+floor(t÷2)弹并至少保留150帧，地雷只搬动。右Q引爆剩余脉冲潜力×0.85×(1+0.04q)；左Q路线×(1+哨卫数×0.12)×B。',
  '6B': '动作倍率×(1+0.025u)。P命中+1珠，最多6。Q用独立靴底，每珠保留概率min(85%,35%+1.2%u+副修留珠加成)，觉醒35%改65%，每次至少消耗1珠；路线再×(1+实际消耗珠数×0.20)，觉醒0.20改0.28。T没有独立逐级系数。',
  '7A': '动作倍率×(1+0.028u)，主吃敏捷远程增伤（力量0%增伤）。P或U加1瞄准，最多3；T标记目标，t≥5或觉醒时也加1。Q消耗全部瞄准；右分支路线再×(1.35+0.25×瞄准)，单箭穿透3；其余5箭穿透1，标记或觉醒允许集中额外命中。P单箭穿透2。',
  '7B': '动作倍率×(1+0.028u)。P/U加1势能，最多4；Q消耗势能，路线再×(1+0.2×势能)，觉醒留下1势能。右分支回收投斧后加min(2,回收数)势能，动作再×(1+min(0.45,回收数×0.15))。左P连锁2/分裂2，Q连锁3/分裂3；右P发1把回旋斧、Q发2把。T没有独立逐级系数。',
  '8A': 'U倍率B=1+0.03u，觉醒倍率1.25。P龙卷风径为物理风伤、Q火山地裂为火焰伤（均附加对应法术点伤×0.65并完整继承阶段3转伤）；领域脉冲底值=(左/未分支22+0.9L+2.5×对应技能等级+点伤×0.65；右42+1.6L+4.2×对应技能等级+点伤×0.65)×对应元素增伤×B×觉醒倍率，风火交叠或30级单首领脉冲再×1.18；默认每15帧一次（副修转化可缩至最低8帧）、存续150帧，左最多3个、右最多1个。右Q先引爆旧领域剩余潜力×0.70×B。T只搬动现有领域，不重置计时。',
  '8B': '所有变身攻击用独立变身兽爪底伤（仅读全局攻速），路线×(1+0.028u)。Q左/未分支狂狼4段、每段0.42；右分支巨熊单段，路线再×(1.58+min(150,护甲×0.16)÷180)（938护甲吃满）并必定施加碎甲（目标物理承伤+18%），追加震地余震(20+1.85L+3.2q+min(120,护甲×0.14))×(1+0.025u)（858护甲吃满）。Q每段回复6+floor(1.2u)生命。P命中+1兽性；觉醒Q末段+1并缩短突袭剩余冷却25帧。T没有独立逐级系数。',
  '8C': '开战兽群质量S=max(0.65,(0.55+0.032(L−1))×(1+0.045q+0.035u))；同种狼生命round(155S)/攻击round(27S)，每只占2容量。右分支依容量召狼145S/25S（2容量）、熊310S/32S（3）、鸦78S/16S（1）、藤92S/13S（1）。Q原始物伤=存活野兽攻击之和×(1+0.03u)；左≥3狼×1.30，右≥3种×1.35，觉醒×1.20，标记×1.18。右≥3种另回复round(18×(1+0.03u))生命。T每次复活1兽至85%生命，不随t提高。P标记，不随p增强标记。',
};

export function primaryNumbersHtml(m: MasteryDefinitionV4): string {
  const rows = Object.values(m.slots).map(s => [s.label, `${s.manaCost} 法力${s.lifeCost ? ` / ${s.lifeCost} 生命` : ''}`, `${s.baseFrames} 帧 / ${s.baseCooldownFrames} 帧`, s.components.map(c => `${c.baseKind}：${num(c.routeMultiplier)}×路线 / ${pct(c.effectiveness)}效用 / ${num(c.segmentWeight)}段权`).join('；')]);
  return renderWikiSkillPointTableHtmlV43(m)
    + '<p>下表为注册基础值，职业公式可能覆盖消耗、动作和段数。1秒=25帧；L=角色等级，p/q/t/u=起手/主攻/战术/终极的有效等级（未解锁为0）。解锁所需主修总硬点为0/2/4/6，分支需10点，觉醒需30点；软等级不提前解锁。按角色实际条件代入公式即可比较本级与下一级，原始伤害仍须经过抗性等结算。</p>'
    + table(['技能', '基础消耗', '基础动作 / 冷却', '基础组件（非最终伤害）'], rows)
    + detail(`primary-formula:${m.masteryId}`, '本路线独立数值公式（含分支、召唤与持续物）', `<p>${esc(primaryFormulas[m.masteryId])}</p>`)
    + detail(`growth:${m.masteryId}`, '逐级伤害倍率（1～40级）', '<p>有效等级 = 1 + 硬点 + 适用装备技能，最高40。1～26级每级增加基准的5.5%，27～35级每级增加3%，36～40级每级增加1.8%；不是每级把最终伤害乘1.055。P/Q交叉协同每5硬点+3%独立协同乘区，最多9%（全战斗载体生效）。下表只描述通用伤害成长，姿态、召唤、蓄力、分支等独立机制不按此表同比增长。</p>' + table(['有效等级', '等级倍率', '再升1级增加基准'], Array.from({ length: 40 }, (_, i) => { const n = i + 1; const g = skillLevelGrowthMultiplierV4(n); return [String(n), pct(g), n === 40 ? '已满' : pct(skillLevelGrowthMultiplierV4(n + 1) - g)]; })));
}

function resonanceHtml(r: ResonanceOptionSpecV4): string {
  if (RESONANCE_PROFILES_BY_ID_V44[r.choiceId]) {
    return detail(`res:${r.choiceId}`, `${r.label} · 逐点收益`, table(['硬点', '动作+元素增伤', '每秒回蓝 / 回血', '护盾 / 减免', '召唤 / 专项倍率'], levels.map(n => {
      const p = evaluateDifferentiatedResonanceV44(r.choiceId, n, resonanceContinuousScaleV4(n));
      const defPct = p.resonanceBlockBonus + p.resonanceDodgeBonus + p.resonancePhysDrBonus + p.resonanceManaShieldBonus;
      const specMult = Math.max(p.resonanceUnitDamageMult, p.resonanceFieldPulseMult, p.resonanceAilmentMult, p.resonanceDetonateMult, p.resonanceCorpseBlastMult, p.resonanceThornsMult);
      return [String(n), pct(p.resonanceIncDamage + Math.max(...p.resonanceIncByElement)), `${num(p.resonanceManaRegenFlat)} / ${num(p.resonanceLifeRegenFlat)}`, defPct > 0 ? `${p.resonanceShieldBonus} / ${pct(defPct)}` : String(p.resonanceShieldBonus), `${num(specMult)}×`];
    })));
  }
  const tags = r.focusTags;
  const defensive = tags.some(t => ['defense', 'shield', 'mana_shield', 'max_life', 'armor', 'dodge'].includes(t));
  const units = tags.some(t => ['summon', 'summon_life', 'command'].includes(t));
  const mana = tags.includes('mana_shield') || tags.includes('spell');
  const life = defensive || tags.includes('regen') || tags.includes('leech');
  return detail(`res:${r.choiceId}`, `${r.label} · 逐点收益`, table(['硬点', '动作增伤', '每秒回蓝 / 回血', '开战护盾（不超过最大生命）', '同伴伤害倍率'], levels.map(n => [String(n), pct(resonanceContinuousScaleV4(n) * (defensive ? 0.45 : 1)), `${num(mana ? n * 0.22 : 0)} / ${num(life ? n * 0.45 : 0)}`, String(defensive ? n * 8 : 0), `${num(units ? 1 + resonanceContinuousScaleV4(n) * 0.9 : 1)}×`])));
}

const inputs: Record<string, string> = {
  perm_str: '永久力量（底值10+投入+生效装备/圣物；法系主职跨修时按max(力量, round(精力×0.78))折算）',
  perm_dex: '永久敏捷（底值10+投入+生效装备/圣物；法系主职跨修时按max(敏捷, round(精力×0.78))折算）',
  perm_vit: '永久体力（底值10+投入+生效装备/圣物）',
  perm_ene: '永久精力（底值10+投入+生效装备/圣物）',
  perm_armor: 'max(实时总护甲, 360+14×(角色等级−1))',
  perm_max_life: '永久最大生命（含生效装备与圣物）',
  perm_max_mana: '永久最大法力（含生效装备与圣物）',
  perm_fcr: '永久施法速度',
  perm_ias: '永久攻击速度（法系主职跨修时按max(攻速, round(施法速度×0.75))折算）',
  perm_deploy_speed: 'max(永久部署速度+永久攻速, round(永久施法速度×0.6))',
  perm_command: '40 + 终极硬点×3 + 永久统御',
  perm_weapon_mass: '主手物理底伤（法系无物理重武时按法术基准折算）',
  perm_pierce_count: 'max(起手硬点÷5, 法系主攻硬点÷6)向下取整，限制1～6',
  perm_aura_invest: '终极硬点×5',
  perm_regen_invest: 'round(永久回蓝×2+永久体力×0.25)',
};

function stage3ExtraNote(c: TransmutationChannelSpecV4): string {
  const tos = c.toElements ?? [];
  const isToPhys = tos.length === 1 && tos[0] === 'phys';
  if (tos.length === 2) return `异系底伤对半均分转入【${tos.map((e) => elements[e]).join('+')}】（如15点各转30%），原生属其中一系时60%全转入互补另一系。`;
  if (c.channelId.startsWith('4c_t_') && isToPhys) return '法术转出的物理伤害命中自动施加「碎甲」（目标承受物理伤害+18%）。';
  if (c.channelId.startsWith('4b_t_') && isToPhys) return '法术转出的物理伤害附带沸血流血，并按物理实伤触发受控生命汲取回血。';
  if (c.channelId.startsWith('7b_t_') && isToPhys) return '法术转出的物理伤害化为破甲弹片，联动战术移场。';
  if (c.channelId.startsWith('5b_t_') && isToPhys) return '法术转出的物理伤害命中同步凝结圣盾护佑。';
  return '直伤、持续脉冲与领域引爆均同步继承阶段2+阶段3转化比例（同向转伤与装备阶段2相加封顶100%）。';
}

function transmuteHtml(c: TransmutationChannelSpecV4): string {
  if (c.kind === 'stage3_conversion') {
    const fromDesc = (c.fromElements ?? []).map((e) => elements[e]).join('/');
    const toDesc = (c.toElements ?? []).map((e) => elements[e]).join('+');
    return detail(
      `trans:${c.channelId}`,
      `${c.label} · 逐点比例`,
      `<p>${esc(fromDesc)}伤害→${esc(toDesc)}伤害，与装备阶段2同向转伤相加封顶100%（不是额外伤害）。转化栏满10硬点可选两通道，两通道分配点数之和不超过转化栏硬点。${esc(stage3ExtraNote(c))}</p>`
        + table(['通道投入', '总转化比例'], levels.map(n => [String(n), pct((c.maxConversionAt15 ?? 0.6) * n / 15)])),
    );
  }
  const output = c.outputStat ?? '';
  let use = '同类输出合计÷250转为动作增伤，最高45%。';
  if (output.startsWith('flat_') || output.endsWith('_quality') || output === 'thorns_base') use = '同类输出合计÷250转为动作增伤，最高45%；并非直接附加等额点伤。';
  else if (output === 'pressure_mitigation') use = '输出÷100转为物理减伤，最多18个百分点，总物免最多50%。';
  else if (output === 'unit_life_survive') use = '输出÷100转为现有同伴生命加成，最多35%。';
  else if (output === 'proc_chance_elem' || output === 'proc_chance_construct') use = '输出÷100增加已注册触发器概率，最多25个百分点，总概率最多95%。';
  else if (output === 'limited_chain_bonus') use = '输出向下取整后增加连锁弹射次数，最多+2。';
  else if (output === 'cd_recovery') use = '输出÷100缩短技能主动冷却时间，最多缩短20%。';
  else if (output === 'charge_retain_rate') use = '输出÷100提高聚气/二阶资源保留概率，最多增加15个百分点（总保留上限85%，每次至少消耗1层）。';
  else if (output === 'field_period_speed') use = '输出÷100加快自然灾变领域脉冲周期，最多提速25%（最低8帧脉冲一次）。';
  return detail(`trans:${c.channelId}`, `${c.label} · 逐点系数`, `<p>${esc(`X = ${inputs[c.inputStat ?? ''] ?? '所需永久输入'}；每点输出 = max(0, min(X, ${c.xMax ?? 'X'}) − ${c.xMin ?? 0}) × ${num(c.slopePerPoint ?? 0)}。临时增益与转化结果不回流。${use}`)}</p>` + table(['通道投入', '乘在有效输入上的系数'], levels.map(n => [String(n), num((c.slopePerPoint ?? 0) * n)])));
}

function inheritanceFormula(spec: InheritanceOptionSpecV4): string {
  const id = spec.choiceId;
  const lines: string[] = [];
  if (spec.replacesSlot === 'T') {
    lines.push('接管战术槽[5]后原T效果停用；等级与阶梯读传承栏，主系T硬点提供+2%/点倍率与5/10/15点-8%/-15%/-20%冷却（下限40帧）；');
  }
  if (spec.grantsSecondResource) {
    lines.push('借用副职第二资源：战斗中每25帧自动蓄能1层，按层数提供 min(42%, 层数×11%×F) 独立更多伤害；');
  }
  const defensive = ['2a_inh_bone_ward', '3b_inh_entropy_shield', '5b_inh_bastion', '8b_inh_stout_hide', '4b_inh_last_stand', '5b_inh_shield_art', 'exp5_inh_bastion', 'exp4_inh_oath'].includes(id);
  if (defensive) {
    lines.push('开战护盾 round((65+2L)×F)，累计最多50%最大生命。' + (['5b_inh_bastion', '5b_inh_shield_art', 'exp5_inh_bastion'].includes(id) ? '格挡增加8%×min(1.5,F)，总上限75%。' : ''));
    return lines.join('');
  }
  if (id === '1a_inh_enchant' || id === '1b_inh_enchant') {
    lines.push('元素点伤 round((16+1.1L)×F)（攻击主职附加至武器，法系主职自适应附加为法术点伤）；' + (id === '1a_inh_enchant' ? '闪电点伤且加法闪电增伤14%×F。' : '火焰点伤且加法火冷增伤各12%×F。'));
    return lines.join('');
  }
  if (id === '1a_inh_lightning_proc' || id === '1b_inh_evocation') {
    lines.push('有效命中后55%概率，10硬点起75%；独立耗蓝4，冷却10帧，10硬点起6帧；原始伤害 round((32+1.2L)×F)。');
    return lines.join('');
  }
  if (id === '1a_inh_mana_shield') {
    lines.push('法盾比例增加22%×min(1.5,F)，总上限75%；战术法力底线至少10。');
    return lines.join('');
  }
  if (id === '2a_inh_undead') {
    lines.push('亡灵1只，10硬点起2只；每只占1召唤容量，受总上限限制。生命 round(115×F×(0.65+0.025×(L−1)))，攻击 round(19×F×(0.65+0.025×(L−1)))，间隔16帧。');
    return lines.join('');
  }
  if (id === '2b_inh_corpse_explosion') {
    lines.push('消耗真实尸体与10法力，冷却25帧；原始毒伤 round((56+1.6L)×max(0.8,F))。无尸时最多每75帧造一具，下次再引爆。');
    return lines.join('');
  }
  if (id === '5a_inh_blessing') {
    lines.push('无现有光环时保留15%最大法力；独立更多伤害 min(22%,10%×F)。');
    return lines.join('');
  }
  if (['6b_inh_boot_art', '7a_inh_skirmish_step', '8b_inh_feral_chase', 'exp6_inh_shadow'].includes(id)) lines.push('闪避增加8%×min(1.5,F)，总上限60%。');
  const objects = ['3a_inh_orbit_body', '5a_inh_hammers', '5a_inh_sanctum', '6a_inh_sentry', '6a_inh_ambush_mine', '6a_inh_blade_trap', '8a_inh_cataclysm', '8a_inh_carrier_field'];
  if (objects.includes(id)) lines.push('每50帧维护1个持续物，存续120帧、每20帧脉冲；脉冲原始值 round((18+0.9L)×F)。');
  if (['7a_inh_prey_mark', 'exp7_inh_mark'].includes(id)) lines.push('每35帧标记目标。');
  if (['2b_inh_venom', '2b_inh_toxin_extract'].includes(id)) lines.push('每35帧施毒，持续75帧；每秒未增幅底值(14+1.1L)×F，持续伤害倍率1.1。');
  if (id === '5b_inh_thorns_active') lines.push('每35帧造成(24+护甲×0.08)×F原始物理伤害。');
  if (['4b_inh_combat_leech', '2a_inh_bone_salvage'].includes(id)) lines.push('每35帧回血 round(14×F)。');
  if (['8c_inh_focus_order', '8c_inh_pack_mend', '8c_inh_master_sync'].includes(id)) {
    lines.push('需要存活同伴/随从，每25帧' + (id === '8c_inh_pack_mend' ? '为每个同伴恢复 round(18×F)生命。' : '追加 round((20+0.8L)×F)原始物理伤害。'));
    return lines.join('');
  }
  if (!['3a_inh_orbit_body', '5a_inh_hammers', '6a_inh_sentry', '8a_inh_cataclysm', '8a_inh_carrier_field'].includes(id)) {
    lines.push('有效命中后45%触发，10硬点起65%；独立冷却15帧，10硬点起10帧；原始伤害 round((24+1.4L)×F)，独立耗蓝0。');
  }
  return lines.join('');
}

export function secondaryNumbersHtml(spec: { resonanceChoices: readonly ResonanceOptionSpecV4[]; transmutationChannels: readonly TransmutationChannelSpecV4[]; inheritanceChoices: readonly InheritanceOptionSpecV4[] }): string {
  return '<p>数值按当前战斗实现。副专精/本职精研需角色10级；每栏最高15硬点。共鸣与传承各选一项，转化10硬点起可选第二通道且两者共用点数预算。基石需主修≥10硬点、副修合计≥6硬点、基石栏≥1硬点。传承有效等级=min(40,硬点+专用软等级)。共鸣/转化/基石只算硬点，传承只接受专用传承软等级。L=角色等级；F=阶段系数×(1+3%×min(39,有效传承等级−1))；阶段仅由硬点1/5/10/15解锁，对应0.60/0.85/1.15/1.45。原始伤害还须经过抗性等结算，护盾/回复受容量限制。</p>'
    + spec.resonanceChoices.map(resonanceHtml).join('') + spec.transmutationChannels.map(transmuteHtml).join('')
    + spec.inheritanceChoices.map(i => detail(`inh:${i.choiceId}`, `${i.label} · 公式与逐点成长`, `<p>${esc(inheritanceFormula(i))}</p>` + table(['硬点（无软等级示例）', 'F'], levels.map(n => [String(n), num(inheritanceContinuousFactorV4(n >= 15 ? 15 : n >= 10 ? 10 : n >= 5 ? 5 : 1, n))])))).join('');
}

export function keystoneNumbersHtml(): string {
  return detail('keystone:numbers', '基石逐点收益与触发限制', '<p>k=基石硬点，K=1+0.025k。通用追加原始伤害 round((22+3L+3.2×本次技能等级)×K)。实付/维持类另加护盾 round((16+0.6L)×K)，累计最多45%生命。计数需3次独立技能；实付累计24；维持间隔25帧；其他模板组冷却25帧（1秒），不会因加点缩短。防御反击用 D=1+0.03k，原始伤害 round(max(24,(22+3.8L+0.08×护甲)×D))，护盾 round(18D)，同样最多45%生命。职业定向效果优先于通用追加伤害，不叠加两份。</p><p>定向：法系主职+血誓双刃/巨武裂地的主攻多蓄5帧，路线分别×1.24K与×1.42K，亡灵协击为攻击×0.85K；法系主职+穿云长弓追加风矢穿透齐射 round((34+3.1L+2.8×技能等级)×K)；法系主职+圣辉骑士每25帧绽放圣光奉献脉冲 round((28+2.6L)×K) 并获护盾 round((20+0.8L)×K)；法系主职+机关诡术命中引爆暗影陷阱 round((32+2.9L+2.5×技能等级)×K)；法系主职+骸骨剧毒命中扩散凋零疫云，每秒底值(24+2.1L)×K持续3秒；血誓+亡灵统御每次加骨盾round(35K)；游侠+自然灾变追加round(40×1.05K)物理风压伤；荒野+元素法师且有同伴时追加round(34K)对应元素伤；同伴模板追加round(34K)同伴元素伤。非投射主修+碎星投枪移动持续物但不重置持续时间，无持续物时荒野主职追加round(32K)物伤。游侠+荒野的独狼需k≥5并启用，仅1只占2容量；质量=1+0.06(k−5)+0.03×共鸣硬点，生命round(240×质量)、攻击round(38×质量)、间隔13帧。</p>' + table(['硬点', '通用倍率K', '防反倍率D'], levels.map(n => [String(n), `${num(1 + 0.025 * n)}×`, `${num(1 + 0.03 * n)}×`])));
}
