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
// 对照各主专精最新 V4.4-M06 runtime handler；持续物、召唤与即时技能不套用通用伤害成长表。
const primaryFormulas: Record<string, string> = {
  '1A': '动作倍率×(1+0.025u)。U法盾=min(75%,38%+1.5%u)；T直伤按G(t)成长且感电持续min(175,100+3(t−1))帧，T投入点数≥5直叠3层感电、≥10冷却-25帧并回12法力、≥15单目标下1次Q+2有界折射。右分支Q路线再×1.25，放电原始值=感电层数×(18+2.2L+1.8q)×(1+0.025u)；左分支Q多1连锁并少1动作帧（最低6帧）。',
  '1B': '动作倍率×(1+0.025u)，右分支再×1.38；左分支交替元素返还实付法力的min(40%,25%+1%u)。Q左分支追加(26+2L+1.8q)×(1+0.025u)火伤；右分支冰爆为(28+2.2L+2.4q)×(1+0.025u)，点燃每秒底值为(22+1.8L+1.6q)×(1+0.025u)，持续100帧、持续伤害倍率1.35；觉醒对精英/首领上述追加值×1.30。T切换极性并赋予下1次异色法术min(14%,0.45%t)元素穿透；T投入点数≥5零耗蓝并回8%可用法力、≥10下1次Q子段基数+45%、≥15冷却-25帧且50帧内冰火抗+8%。',
  '2A': '召唤质量S=max(0.65,(0.55+0.032(L−1))×(1+0.045q+0.035u))。Q召唤守卫生命190S/攻击27S、法师105S/38S、战士105S/27S（均round），占用2/2/1容量；右分支只召1只占6容量的魔像，质量再×(1+min(0.72,max(0,容量−6)×0.12))，生命320S、攻击50S。T重铸回复round(79+14(t−1)+2L)亡灵生命，主动献祭爆破=round(110S×(1+0.025(t−1)))物伤（魔像220S）；T投入点数≥5亡灵63帧18%减伤/献祭+1骨、≥10(或觉醒)允许献祭魔像、≥15左系63帧内下次Q零耗骨/右系返50%重召法力并获75帧14%生命骨盾。满编Q路线×1.25×(1+0.025u)，觉醒1.25改1.55。',
  '2C': '诅咒效力M=(1+装备诅咒效力)×(1+1.5%u)×首领系数(常规1.0/首领0.60/觉醒0.80+装备加成，封顶0.90)。U展开175帧深渊咒域，域内烙印并发上限2～3枚（左系1级即3枚，其余u≥12为3枚），域内异常流速+min(32%,12%+0.6%u)。P造成0.82×G(p)×(1+2%u)秘法伤并编织破抗(min(36,round((10+0.45(p−1))M)))、衰弱(降攻min(32%,(12%+0.35%(p−1))M)，左系附魔×0.75)、苦痛(持续伤害易伤min(48%,(15%+0.6%(p−1))M))。Q显式秘法直伤=(42+4.1L+5.2q+0.85×秘法点伤)×(1+秘法增伤)×(1+0.32×充能和)×协同×(1+2.5%u)×(1+诅咒效力)，泄放充能至0.55(右0.25)，并挂100帧剧毒波(20+2L+2.6q+0.5毒点伤)×(1+0.25n)×协同；右系额外萃取65%余毒×0.88×(1+0.30+2.8%q)并60%溅射3邻敌。T剥离1诅咒+每类1层(◆5为2层)持续伤害，挂125帧逆咒毒(26+2.4L+3.4t)×(1+0.22×max(0,净化数−1))；◆10封锁首领100帧闪现，◆15结75帧min(24%,10%+3.5%净化数+0.2%t)护盾。',
  '2B': '动作倍率×(1+0.025u)。P毒每秒底值=(22+2.2L+2.4p)×(1+0.025u)，持续125帧，左分支持续倍率1.55、其余1.15，觉醒且单首领底值×1.25。左Q按命中时仍存续的至多4层有效瘟毒进行非消耗催化（单层标准秒伤D×2.40秒×(0.72+0.018q)×(1+0.025u)，不扣减原毒剩余帧，4.2m内最多2名邻敌承接50%毒伤）；其他Q追加(48+4.4L+4.5q)×(1+0.025u)毒伤。T造尸并赋予100帧单次「疫源催化」使下次Q总伤+min(18%,0.6%t)；T投入点数≥5单次造2尸（场上总上限12）、≥10冷却-25帧并施加63帧10%毒火易伤（首领5%）、≥15单首领无自然尸返下次Q 45%法力。',
  '3A': 'P产热22，Q通常产热12；产热受装备产热效率影响。Q倍率×(1+0.02u)，热量35～75再×1.28且少2动作/前摇帧（最低6/2）。右分支热量≥85时Q×2.35、觉醒再×1.22，热量置20并锁35帧。U星轨每次脉冲底值24+1.15L+4.5u，15帧一次、持续175帧、最多3个。T降热min(58,30+1.1(t−1))×(1+散热效率)，觉醒且散热后热量35～75追加42+2L秘法伤；T投入点数≥5回10%可用法力、≥10落入35～75温区时星体下3次脉冲+16%、≥15过载期可强解过载（当次冷却+35帧）。',
  '3B': '动作倍率×(1+0.025u)。P产热28；T聚拢min(4.4,3.2+0.04(t−1))米并安全产热15（热量≤75时额外+0.5(t−1)，封顶98不过载）；T投入点数≥5施加63帧减速与8%秘法易伤（首领4%）、≥10冷却-25帧且命中首领安全补热+10、≥15按热量结63帧最高14%生命熵盾。Q左/未分支消耗至多30热量，右分支消耗全部；路线再×(1+消耗热量÷100×系数)，系数左0.75/右1.45；觉醒打精英/首领再×1.25。Q护盾=round((消耗热量×1.4+实付法力×1.2)×(1+0.04u))。',
  '4A': '动作倍率×(1+0.025u)，左右手交替。T招架=min(48%,25%+1.5%t)，招架反击物伤按G(t)×(1+min(24%,1.2%×max(0,t−16)))成长；T投入点数≥5开启+2怒气且窗口30→50帧、≥10窗口内首次招架延长+20帧（限1次，总覆盖≤56%）、≥15窗口期免硬直且50帧内Q怒耗4→3。Q消耗4怒气（减免期3）；右分支4段×0.34，其余2段×0.68；左分支Q路线再×1.28，P再×1.20。P命中+2怒气；觉醒Q首段+1怒气。',
  '4B': '动作倍率×(1+0.028u)。Q在出手前预判命中帧仍存续的流血且核验付血后生命严格高于战术安全线：实际支付max(10,floor(当前生命×8%))且不可付死，支付成功路线再×(1+min(0.65,实付生命÷120))，条件不满足时不施放也不扣血；右分支支付后生命<45%时护盾+实付生命×(1.4+0.05u)，上限35%生命。P回复round((左22/其余14)×(1+0.03u))，流血每秒底值(22+2L+2p+主手物理×18%)×(1+0.025u)，持续125帧、倍率1.25。Q撕裂提取60%剩余流血底值，效率75%（觉醒95%），加法增伤35%+3%u。T突进物伤按G(t)成长，命中回复已损生命min(14%,4%+0.4%(t−1))；T投入点数≥5延长流血+45帧（上限125帧）、≥10获63帧15%直伤减免、≥15对<35%生命目标×1.18处决并返下次Q 50%实付生命。',
  '4C': '动作倍率×(1+0.028u)。非右Q消耗2怒气、路线再×1.25，前摇5帧/动作11帧；右Q消耗3怒气，基础蓄力14帧/挥击12帧，蓄力速度=0.15+0.01u，完成第3阶段路线再×2.25，蓄力帧=max(4,ceil(14÷(1.15+0.01u)))。右分支或觉醒Q余震=(24+主手物理底伤×0.52+5q+2.2L)×(1+0.025u)。T跳斩按G(t)成长，落地63帧降低敌攻速/移速min(18%,6%+0.5%(t−1))；T投入点数≥5命中+2怒气、≥10右系下次Q蓄力帧按max(4,ceil(帧×0.72))缩短/左系下2次横扫半径+18%、≥15跃击及落地30帧护甲+25%且免硬直。',
  '5A': 'U首次保留20%最大法力；光环倍率A=1.14+0.025u，觉醒倍率1.22。P祝锤脉冲底值=(24+1.56L+4.3p+法术魔法点伤×2.3)×魔法增伤倍率×主攻协同×光环倍率×觉醒倍率，每0.48秒一次。仅剩一名精英或首领时，首次脉冲提前至0.24秒，脉冲伤害×2.08；右分支每枚覆盖目标的锤再加4%（最高20%）。角色超过52级且有多个敌人时，右分支脉冲×0.54，其余×0.64。右分支5锤/200帧，其余3锤/125帧。非右Q回收剩余脉冲潜力的75%（觉醒85%）。T搬动在场祝锤（无锤防空放）并激发单次合一圣环脉冲=单锤脉冲×(0.45+0.015(t−1))×(1+0.12×max(0,锤数−1))；T投入点数≥5祝锤恢复+30帧寿命（单锤限1次、不超上限）、≥10冷却-25帧且下次P零耗蓝、≥15祝锤接续3次脉冲周期缩至10帧。',
  '5C': '光环强度 M=(1+装备光环效果)×(1+1.8%u)。基础保留率左 55% / 右 35%，右系额外 +25% 保留效率。效率上限 60%，只降低占用，不削弱光环。至少留出 18% 最大法力和已解锁技能最高消耗中的较大值。U 惩戒每 25 帧（左 18 帧）对 5 米内敌人造成火、电各半伤害，底值=(28+2.3L+4.8u+0.65×火电点伤)×M×(1+0.45×基础保留率)，多敌时乘 0.16。削火电抗 min(28,round((8+0.4u)M))。坚毅四抗 +min(48,round((16+0.7u)M))，每秒回血 round((12+0.9L+2.2u)M)。右系额外提供最大抗性和持续减伤，坚毅效果的 75% 共享给友军。u≥8 时祈福每秒缩短持续伤害 4 帧。P 命中主目标 +1 音节（上限 4），开启光环时追加脉冲底值的 38%（单敌 85%）。Q 消耗全部 k 枚音节，火电各半，基础伤害=(46+4.2L+5.8q+0.80×火电点伤)×(1+0.22k)×(1+0.18×光环数)×协同×M，单敌主目标乘 1.70，多敌乘 0.78。觉醒后每点溢出抗性增加 0.2% 圣伤，最多 24%。自己与存活佣兵各获自身最大生命 (4+1.5k)% 的护盾，持续 3 秒。T 恢复最大生命的 min(22%,10%+0.4%t)，为自己和存活佣兵清除每类持续伤害最多 2 层。◆5 额外解除自身 1 个诅咒，基础冷却缩短 0.6 秒；◆10 四系最大抗性 +4%，持续 4 秒（本职专精适配后 6 秒）；◆15 每净化 1 层获得 2 枚音节，下次 Q 伤害 +18%，未净化时仅获得 1 枚音节。',
  '5B': 'U首次保留20%最大法力，格挡=min(75%,max(盾牌格挡,35%)+8%+1%u)（需持盾，重复施放不叠加）；光环倍率A=1.12+0.026u，所有攻击用独立盾底。Q路线×(1+0.18×消耗裁决层数+min(140,护甲×0.15)÷200)×A（934护甲吃满），非右觉醒再×1.22并加round(32+护甲×0.04)护盾（上限40%生命）。T左/默认75帧护甲+(18%+1%(t−1))，右T替换为荆棘盾反=round((45+盾底伤×0.85+min(180,护甲×0.22)+6t)×A)（819护甲吃满，75%范围溅射，觉醒另加60护盾）；T投入点数≥5立即+1裁决、≥10左系下次Q×1.16破甲直伤/右系冷却-25帧、≥15获63帧12%生命圣盾与+8%全元素抗（受上限约束）。',
  '6A': 'U倍率B=1+0.03u，觉醒倍率1.25；布设与引爆动作仅读「机关部署速度」（基础14帧，最低5帧）。P机关脉冲底值=(30+1.75L+5.0p+右分支10+对应元素法术点伤×0.72)×对应元素加法增伤倍率×B×觉醒倍率（继承阶段3转伤）；左哨卫12帧/次、10弹、180帧，右地雷第8帧首次触发，之后每13帧一次、4弹、160帧。T左系给哨卫装填10+floor(t÷2)+(T投入点数≥5?2:0)弹并使下2发齐射+min(20%,0.8%t)，右系赋予在场诡雷+min(12%,0.5%t)火穿且T投入点数≥5未满上限免费补1雷（允许空场）；T投入点数≥10冷却-20帧并锁定首领、≥15获63帧+18%部署速度。右Q引爆剩余潜力×0.85×(1+0.04q)；左Q路线×(1+哨卫数×0.12)×B。',
  '6C': 'U唤出250帧暗影分身(左2具×(42%+0.6%u)，右1具×(55%+0.8%u))复刻英雄税前直伤×(1+分身增伤)(不吃召唤增伤、不挂持续伤害)并分摊25%前排溅射；消解激活期按规避和E=(有效闪避+招架)折算持续伤害减免min(28%/觉醒35%+装备上限,E×(0.22+0.006u+装备折算)+觉醒10%)、物免min(16%,0.18E)与四抗min(38,round(12+0.85u))。P左右手交替0.78×G(p)物伤(双爪/双匕额外-1帧，最低4帧)，挂100帧毒(16+1.6L+2.1p+0.22×手物理)×协同、100帧流血(14+1.4L+1.8p+0.24×手物理)×协同及1层死印(上限5)。Q消耗d层死印造成1.18×G(q)×(1+0.09d)×(1+0.16×双异常)×协同物伤(双持追击0.65×副手)，并催化目标毒血未增幅每秒底伤和×min(1.15,0.45+0.02q)×(右1.30)的物毒均分直伤。T激活150帧消解，对4.5m造成(32+3L+4.2t)秘法伤并推迟敌出招；◆5净2层毒血并+2死印，◆10首领100帧迷乱，◆15获100帧免冰缓与+12%闪避。',
  '6B': '动作倍率×(1+0.025u)。P命中+1珠，最多6。Q用独立靴底，每珠保留概率min(85%,35%+1.2%u+副修留珠加成+战术留珠)，觉醒35%改65%，每次至少消耗1珠；路线再×(1+实际消耗珠数×0.20)，觉醒0.20改0.28。T赋予75帧+(10%+0.7%(t−1))闪避（总上限60%）；T投入点数≥5立即+1珠、≥10下次Q每珠保留率+10%（必耗至少1珠）、≥15解除自身冰缓减速且下次Q终结×1.15。',
  '7A': '动作倍率×(1+0.028u)，主吃敏捷远程增伤（力量0%增伤）。P或U加1瞄准，最多3。T标记目标150帧，削减目标物理与元素抗性min(20%,8%+0.48%(t−1))（不破免，首领折半最多-10%，重施仅刷新）；T投入点数≥5(或觉醒)施放+1瞄准、≥10印记目标阵亡跳传6米内最近存活精英/敌人（保留剩余帧并重算首领折半）、≥15对印记目标下2次Q暴击率+8%。Q消耗全部瞄准；右分支路线再×(1.35+0.25×瞄准)，单箭穿透3；其余5箭穿透1，标记或觉醒允许集中额外命中。',
  '7B': '动作倍率×(1+0.028u)。P/U加1势能，最多4；Q消耗势能，路线再×(1+0.2×势能)，觉醒留下1势能。右分支回收投斧后，下次P或Q加min(2,回收数)势能，动作再×(1+min(0.45,回收数×0.15))。左P连锁2/分裂2，Q连锁3/分裂3；右P发1把回旋斧、Q发2把。T赋予接续3次投掷+25%弹速且分裂(50%)与回程(40%)伤害保持率+min(16%,0.6%t)（总保持≤100%）；T投入点数≥5立即+1势能、≥10左系下次Q+1有界连锁/右系立即触发1次接斧增益并回8法力、≥15冷却-20帧且单目标无分裂Q×1.16。',
  '8A': 'U倍率B=1+0.03u，觉醒倍率1.25。P龙卷风径为物理风伤、Q火山地裂为火焰伤（均附加对应法术点伤×0.65并完整继承阶段3转伤）；领域脉冲底值=(左/未分支22+0.9L+2.5×对应技能等级+点伤×0.65；右42+1.6L+4.2×对应技能等级+点伤×0.65)×对应元素增伤×B×觉醒倍率，风火交叠或30级单首领脉冲再×1.18；默认每15帧一次（副修转化可缩至最低8帧）、存续150帧，左最多3个、右最多1个。右Q先引爆旧领域剩余潜力×0.70×B。T搬动领域（不刷首跳）微聚周围非首领敌人并使领域下2次脉冲+min(18%,0.7%t)；T投入点数≥5恢复+25帧寿命（单场限1次）、≥10冷却-20帧且左系单元素场免费补75帧互补场、≥15身处自身场内14%减伤。',
  '8B': '所有变身攻击用独立变身兽爪底伤（仅读全局与兽爪攻速），路线×(1+0.028u)。Q左/未分支狂狼4段、每段0.42；右分支巨熊单段，路线再×(1.58+min(150,护甲×0.16)÷180)（938护甲吃满）并必定施加碎甲（目标物理承伤+18%），追加震地余震(20+1.85L+3.2q+min(120,护甲×0.14))×(1+0.025u)（858护甲吃满）。Q每段回复6+floor(1.2u)生命。P命中+1兽性；觉醒Q末段+1并缩短突袭剩余冷却25帧。T猛扑按G(t)成长且63帧降低周围敌人攻击伤害min(14%,5%+0.35%(t−1))；T投入点数≥5命中+1野性并回4%最大生命、≥10狼形63帧兽爪攻速+14%/熊形63帧min(15%生命,16%护甲)震地盾、≥15下次满野性Q释放免硬直打断。',
  '8C': '开战兽群质量S=max(0.65,(0.55+0.032(L−1))×(1+0.045q+0.035u))；同种狼生命round(155S)/攻击round(27S)，每只占2容量。右分支依容量召狼145S/25S（2容量）、熊310S/32S（3）、鸦78S/16S（1）、藤92S/13S（1）。P标记使兽群普攻与奔袭×(1+min(0.30,0.18+0.005(p−1)))且每5/10/15投入点数给Q+3%/6%/9%协同。Q原始物伤=存活野兽攻击之和×(1+0.03u)×协同；左≥3狼×1.30，右≥3种×1.35并回round(18×(1+0.03u))生命，觉醒×1.20，乘猎手印记倍率。T复苏倒地兽至min(100%,85%+0.6%(t−1))生命，无倒地兽时治疗伤兽(20%+0.7%(t−1))生命；T投入点数≥5赋予63帧22%减伤与免控、≥10冷却-25帧且同时作用2兽、≥15在场存活野兽63帧+12%攻速。',
};

const BASE_KIND_ZH: Record<string, string> = { W: '兵刃', S: '法术', B: '盾牌', K: '战靴', C: '兽爪' };
export function primaryNumbersHtml(m: MasteryDefinitionV4): string {
  const rows = Object.values(m.slots).map(s => [s.label, `${s.manaCost} 法力${s.lifeCost ? ` / ${s.lifeCost} 生命` : ''}`, `${s.baseFrames} 帧 (${num(s.baseFrames / 25)}秒) / ${s.baseCooldownFrames > 0 ? `${s.baseCooldownFrames} 帧 (${num(s.baseCooldownFrames / 25)}秒)` : '无冷却'}`, s.components.map(c => `${BASE_KIND_ZH[c.baseKind] ?? c.baseKind}：${num(c.routeMultiplier)}×路线 / ${pct(c.effectiveness)}效用 / ${num(c.segmentWeight)}段权`).join('；')]);
  const formulaLegend = '符号与取整说明：1 秒 = 25 帧；L = 角色等级，p / q / t / u = 起手[6] / 主攻[7] / 战术[5] / 终极强化[8] 的当前有效等级（未解锁为 0），G(...) = 对应有效等级的通用伤害倍率；round(...) 表示四舍五入取整，floor / ceil 表示向下 / 向上取整，min / max 表示受上限或下限约束。';
  return renderWikiSkillPointTableHtmlV43(m)
    + '<p>适用规则与例外：主专精累计已投入满 0 / 2 / 4 / 6 点依次解锁四项技能，满 10 点可选左右分支，满 30 点解锁流派觉醒；战术 [5] 的 5 / 10 / 15 点阶段效果与起手 [6] / 主攻 [7] 互相提供的 3% / 6% / 9% 独立伤害加成均只按已投入点数计算，装备额外技能等级不会提前解锁。详细计算公式与逐级倍率可在下方展开查阅。</p>'
    + table(['技能', '基础消耗', '基础动作 / 冷却', '基础伤害构成（敌方减伤前）'], rows)
    + detail(`primary-formula:${m.masteryId}`, '展开查看：本流派详细计算公式（含变量、取整与上限说明）', `<p class="text-[#b8a586]">${esc(formulaLegend)}</p><p>${esc(primaryFormulas[m.masteryId])}</p>`)
    + detail(`growth:${m.masteryId}`, '展开查看：逐级伤害倍率表（1～40级）', '<p>有效等级 = 1 + 已投入点数 + 装备额外技能等级，上限 40 级。1～26 级每级提高基准的 5.5%，27～35 级每级提高 3%，36～40 级每级提高 1.8%（按基准累加，不是每级再乘 1.055）。起手 [6] 与主攻 [7] 已投入满 5 / 10 / 15 点时，分别使对方技能伤害总计独立提高 3% / 6% / 9%（所有攻击方式均适用）。召唤、姿态、蓄力等专属机制按上方流派公式独立计算。</p>' + table(['有效等级', '等级倍率', '再升1级增加基准'], Array.from({ length: 40 }, (_, i) => { const n = i + 1; const g = skillLevelGrowthMultiplierV4(n); return [String(n), pct(g), n === 40 ? '已满' : pct(skillLevelGrowthMultiplierV4(n + 1) - g)]; })));
}

function resonanceHtml(r: ResonanceOptionSpecV4): string {
  if (RESONANCE_PROFILES_BY_ID_V44[r.choiceId]) {
    return detail(`res:${r.choiceId}`, `${r.label} · 逐点收益`, table(['投入点数', '动作+元素增伤', '每秒回蓝 / 回血', '护盾 / 减免', '召唤 / 专项倍率'], levels.map(n => {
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
  return detail(`res:${r.choiceId}`, `${r.label} · 逐点收益`, table(['投入点数', '动作增伤', '每秒回蓝 / 回血', '开战护盾（不超过最大生命）', '同伴伤害倍率'], levels.map(n => [String(n), pct(resonanceContinuousScaleV4(n) * (defensive ? 0.45 : 1)), `${num(mana ? n * 0.22 : 0)} / ${num(life ? n * 0.45 : 0)}`, String(defensive ? n * 8 : 0), `${num(units ? 1 + resonanceContinuousScaleV4(n) * 0.9 : 1)}×`])));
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
  perm_command: '40 + 终极投入点数×3 + 永久统御（非召唤本职精研按精力/力量协同折算）',
  perm_weapon_mass: '主手物理/盾牌/兽爪底伤（无物理重武时按等级质量基准折算）',
  perm_pierce_count: 'max(起手投入点数÷5, 法系主攻投入点数÷6)向下取整，限制1～6',
  perm_aura_invest: '终极投入点数×5 + 主修协同 + 等级基底',
  perm_regen_invest: 'round(永久回蓝×2+永久体力×0.25)',
  perm_reserve_invest: 'min(180, 光环基础投入 + round(永久魔力保留效率×250))',
  perm_evasion_invest: 'min(160, round((永久装备闪避+永久武器招架)×200 + 永久敏捷×0.22))',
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
      `<p>${esc(fromDesc)}伤害→${esc(toDesc)}伤害，与装备阶段2同向转伤相加封顶100%（不是额外伤害）。跨职双修且合法候选≥2时转化栏满10点可选两通道（本职精研固定单通道），两通道分配点数之和不超过转化栏投入点。${esc(stage3ExtraNote(c))}</p>`
        + table(['通道投入', '总转化比例'], levels.map(n => [String(n), pct((c.maxConversionAt15 ?? 0.6) * n / 15)])),
    );
  }
  const output = c.outputStat ?? '';
  let use = '同类输出合计÷250转为动作增伤，最高45%。';
  if (output === 'unit_ias_quality') use = '输出×0.45%附加为召唤物攻速，并按比例增强同伴协击质量。';
  else if (output === 'pack_assist_quality') use = '输出按比例提升同伴伤害倍率与主攻协同动作增伤。';
  else if (output === 'thorns_base') use = '输出直接附加至格挡/主动荆棘反伤底值。';
  else if (output === 'post_pay_shield_quality') use = '实付法力施放技能后按输出凝结熵变护盾（受生命上限约束）。';
  else if (output.startsWith('flat_') || output.endsWith('_quality')) use = '同类输出合计÷250转为动作增伤，最高45%；并非直接附加等额点伤。';
  else if (output === 'pressure_mitigation') use = '输出÷100转为物理减伤，最多18个百分点，总物免最多50%。';
  else if (output === 'unit_life_survive') use = '输出÷100转为现有同伴生命加成，最多35%。';
  else if (output === 'proc_chance_elem' || output === 'proc_chance_construct') use = '输出÷100增加已注册触发器概率，最多25个百分点，总概率最多95%。';
  else if (output === 'limited_chain_bonus') use = '输出向下取整后增加连锁弹射次数，最多+2。';
  else if (output === 'cd_recovery') use = '输出÷100缩短技能主动冷却时间，最多缩短20%。';
  else if (output === 'charge_retain_rate') use = '输出÷100提高聚气/二阶资源保留概率，最多增加15个百分点（总保留上限85%，每次至少消耗1层）。';
  else if (output === 'field_period_speed') use = '输出÷100加快自然灾变领域脉冲周期，最多提速25%（最低8帧脉冲一次）。';
  else if (output === 'hex_pen_quality') use = '输出乘厄咒共鸣放大后÷10转为全元素与毒素穿透，最高+12%。';
  else if (output === 'dot_pressure_mitigation') use = '输出÷100转为持续伤害减免（最高22%），并同步转化0.8×输出点四系抗性（最高+16%）。';
  else if (output === 'flat_holy_elem') use = '输出对半附加为法术与主副手兵刃火焰+闪电神圣点伤，同时计入动作增伤池。';
  else if (output === 'fade_dot_and_phys_mit') use = '输出÷100转为持续伤害减免，并按50%比例同步附加为物理减伤。';
  else if (output === 'dual_ailment_quality') use = '输出×0.2%附加为中毒与流血异常幅度加成，并计入动作增伤池。';
  return detail(`trans:${c.channelId}`, `${c.label} · 逐点系数`, `<p>${esc(`X = ${inputs[c.inputStat ?? ''] ?? '所需永久输入'}；每点输出 = max(0, min(X, ${c.xMax ?? 'X'}) − ${c.xMin ?? 0}) × ${num(c.slopePerPoint ?? 0)}。临时增益与转化结果不回流。${use}`)}</p>` + table(['通道投入', '乘在有效输入上的系数'], levels.map(n => [String(n), num((c.slopePerPoint ?? 0) * n)])));
}

function inheritanceFormula(spec: InheritanceOptionSpecV4): string {
  const id = spec.choiceId;
  const lines: string[] = [];
  if (spec.replacesSlot === 'T') {
    lines.push('接管战术槽[5]后原T效果停用；等级与阶梯读传承栏，主系T投入点数提供+2%/点倍率与5/10/15点-8%/-15%/-20%冷却（下限40帧）；');
  }
  if (spec.grantsSecondResource) {
    lines.push('借用副职第二资源：战斗中每25帧自动蓄能1层，按层数提供 min(42%, 层数×11%×F) 独立更多伤害；');
  }
  const defensive = ['2a_inh_bone_ward', '3b_inh_entropy_shield', '5b_inh_bastion', '8b_inh_stout_hide', '4b_inh_last_stand', '5b_inh_shield_art', 'exp5_inh_vow', 'exp4_inh_bloodline'].includes(id);
  if (defensive) {
    lines.push('开战护盾 round((65+2L)×F)，累计最多50%最大生命。' + (['5b_inh_bastion', '5b_inh_shield_art', 'exp5_inh_vow'].includes(id) ? '格挡增加8%×min(1.5,F)，总上限75%。' : ''));
    return lines.join('');
  }
  if (id === '1a_inh_enchant' || id === '1b_inh_enchant') {
    lines.push('元素点伤 round((16+1.1L)×F)（附加至武器/盾/靴/爪载体，法系主职自适应附加为法术点伤）；' + (id === '1a_inh_enchant' ? '闪电点伤且加法闪电增伤14%×F。' : '冰火双元均分点伤且加法火冷增伤各12%×F。'));
    return lines.join('');
  }
  if (id === '1a_inh_lightning_proc' || id === '1b_inh_evocation') {
    lines.push('有效命中后55%概率，10投入点数起75%；独立耗蓝4，冷却10帧，10投入点数起6帧；原始伤害 round((32+1.2L)×F)。');
    return lines.join('');
  }
  if (id === '1a_inh_mana_shield') {
    lines.push('法盾比例增加22%×min(1.5,F)，总上限75%；战术法力底线至少10。');
    return lines.join('');
  }
  if (id === '2a_inh_undead') {
    lines.push('亡灵1只，10投入点数起2只；每只占1召唤容量，受总上限限制。生命 round(115×F×(0.65+0.025×(L−1)))，攻击 round(19×F×(0.65+0.025×(L−1)))，间隔16帧。');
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
  if (['6b_inh_boot_art', '7a_inh_skirmish_step', '8b_inh_feral_chase', 'exp6_inh_evade'].includes(id)) lines.push('闪避增加8%×min(1.5,F)，总上限60%。');
  const objects = ['3a_inh_orbit_body', '5a_inh_hammers', '5a_inh_sanctum', '6a_inh_sentry', '6a_inh_ambush_mine', '6a_inh_blade_trap', '8a_inh_cataclysm', '8a_inh_carrier_field'];
  if (objects.includes(id)) lines.push('每50帧维护1个持续物，存续120帧、每20帧脉冲；脉冲原始值 round((18+0.9L)×F)。');
  if (['7a_inh_prey_mark', 'exp7_inh_mark'].includes(id)) lines.push('每35帧标记目标。');
  if (['2b_inh_venom', '2b_inh_toxin_extract'].includes(id)) lines.push('每35帧施毒，持续75帧；每秒未增幅底值(14+1.1L)×F，持续伤害倍率1.1。');
  if (id === '5b_inh_thorns_active') lines.push('每35帧造成(24+荆棘转化+护甲×0.08)×F原始物理伤害。');
  if (['4b_inh_combat_leech', '2a_inh_bone_salvage'].includes(id)) lines.push('每35帧回血 round(16×F)。');
  if (['8c_inh_focus_order', '8c_inh_pack_mend', '8c_inh_master_sync'].includes(id)) {
    lines.push('需要存活同伴/随从，每25帧' + (id === '8c_inh_pack_mend' ? '为每个同伴恢复 round(18×F)生命。' : '追加 round((20+0.8L)×F)原始物理伤害。'));
    return lines.join('');
  }
  if (!['3a_inh_orbit_body', '5a_inh_hammers', '6a_inh_sentry', '8a_inh_cataclysm', '8a_inh_carrier_field', '5a_inh_sanctum', '6a_inh_blade_trap', '6a_inh_ambush_mine', '2b_inh_venom', '5b_inh_thorns_active', '4b_inh_combat_leech', '2a_inh_bone_salvage', '7a_inh_prey_mark', '8b_inh_feral_chase'].includes(id) && !spec.grantsSecondResource) {
    lines.push('有效命中后45%触发，10投入点数起65%；独立冷却15帧，10投入点数起10帧；原始伤害 round((24+1.4L)×F)，独立耗蓝0。');
  }
  return lines.join('');
}

export function secondaryNumbersHtml(spec: { resonanceChoices: readonly ResonanceOptionSpecV4[]; transmutationChannels: readonly TransmutationChannelSpecV4[]; inheritanceChoices: readonly InheritanceOptionSpecV4[] }): string {
  const inhLegend = '变量与取整说明：L = 角色等级；F = 传承强度系数 = 档位系数 × (1 + 3% × 最高计至 39 的(有效传承等级 − 1))，其中 1 / 5 / 10 / 15 已投入点数档位分别对应 0.60 / 0.85 / 1.15 / 1.45；round 表示四舍五入取整，min / max 表示受上下限约束。';
  return '<p>适用条件与例外：角色 10 级解锁副专精或本职精研，每栏最多投入 15 点。共鸣、转化、基石仅按已投入点数生效；传承技能投入至少 1 点后可享受「装备额外传承等级」（有效等级上限 40 级，但 1 / 5 / 10 / 15 点档位只看已投入点数）。跨职双修在转化栏满 10 点且候选≥2项时可分配第二通道（本职精研固定单通道）；基石需主专精已投≥10点、副专精合计已投≥6点且基石栏≥1点。展开下方各条目可查看详细计算公式与逐点数值。</p>'
    + spec.resonanceChoices.map(resonanceHtml).join('') + spec.transmutationChannels.map(transmuteHtml).join('')
    + spec.inheritanceChoices.map(i => detail(`inh:${i.choiceId}`, `${i.label} · 公式与逐点成长`, `<p class="text-[#b8a586]">${esc(inhLegend)}</p><p>${esc(inheritanceFormula(i))}</p>` + table(['已投入点数（无装备额外等级示例）', '强度系数 F'], levels.map(n => [String(n), num(inheritanceContinuousFactorV4(n >= 15 ? 15 : n >= 10 ? 10 : n >= 5 ? 5 : 1, n))])))).join('');
}

export function keystoneNumbersHtml(): string {
  return detail('keystone:numbers', '基石逐点收益与触发限制', '<p>k=基石投入点数，K=1+0.025k。通用追加原始伤害 round((22+3L+3.2×本次技能等级)×K)。实付/维持类另加护盾 round((16+0.6L)×K)，累计最多45%生命。计数需3次独立技能（25帧触发冷却）；实付累计24（25帧触发冷却）；维持间隔25帧；冷却与变形模板组冷却50帧（2秒）。防御反击用 D=1+0.03k，法系主职按法术元素增伤与法术点伤自适应结算，近战/盾卫按护甲结算，另加护盾最多45%生命。职业定向效果优先于通用追加伤害，不叠加两份。</p><p>定向：双刃+元素雷链4层引爆有界3目标雷弧（20帧触发冷却）；剧毒+机关尸爆工程师支持英雄优先/机关优先双模式；长弓+自然召唤独狼随等级成长（1+0.042(L−1)）并撕裂印记弱点回馈瞄准；盾卫+元素格挡积蓄雷盾新星；星界+机关稳态充能/高热聚变泄热；荒野+元素按在场狼群数量协同雷链放电。</p>' + table(['投入点数', '通用倍率K', '防反倍率D'], levels.map(n => [String(n), `${num(1 + 0.025 * n)}×`, `${num(1 + 0.03 * n)}×`])));
}
